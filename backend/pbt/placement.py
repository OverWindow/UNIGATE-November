import re
import secrets
from datetime import datetime, timedelta

from django.contrib.sessions.models import Session
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from django.views.decorators.http import require_GET, require_POST

from accounts.analytics import browser_client_id, event_batch
from accounts.rate_limits import record_attempt, request_subject
from item_stats.reading import band, level
from .ability import (PLACEMENT, SCALES, combined_summary, difficulty, evidence, import_history,
                      lock_learner, next_position, projected_points, refresh, score, summary)
from .bank import BankNotReady, load_placement_questions
from .models import Ability, AbilityResponse
from .views import available, payload, published_exams, response


def first_exam(section):
    # Only the free, first published form is calibrated for the diagnostic.
    exam = published_exams("pbt").filter(section=section).first()
    return exam if exam and exam.display_order == 1 else None


def questions_for(exam):
    if not exam:
        raise BankNotReady
    section = exam.section
    wanted = PLACEMENT[section]
    questions = load_placement_questions(exam.source_set_id, section, wanted)
    for position in wanted:
        q = questions.get(position)
        if not q or q["snapshot"].get("groupId"):
            raise BankNotReady
        q["difficulty"] = difficulty(section, position, q["source_item_id"], q["snapshot"])
        if q["difficulty"] is None:
            raise BankNotReady
    return questions


def version_for(owner, section, revision):
    return salted_hmac("pbt.placement", f"{owner}:{SCALES[section].VERSION}:{revision}", algorithm="sha256").hexdigest()


def public_question(owner, section, question):
    snapshot = question["snapshot"]
    public = {k: v for k, v in snapshot.items() if not k.startswith("_")}
    public.update(position=PLACEMENT[section].index(question["position"]) + 1, selectedOption=None,
                  version=version_for(owner, section, snapshot["_itemVersion"]))
    return public


def graded_response(user_id, section, question, option, answered_at):
    return AbilityResponse(
        user_id=user_id, section=section, item_id=question["source_item_id"], position=question["position"],
        item_version=question["snapshot"]["_itemVersion"], difficulty=question["difficulty"],
        is_correct=option == question["correct_answer"], source="placement", answered_at=answered_at,
    )


def reading_state(profile, exam, question=None, guest_result=None):
    # Keep the original single-section response for clients deployed before combined tests.
    complete = profile is not None and profile.placement_completed_at is not None
    data = {
        "status": "completed" if complete else "in_progress" if profile else "not_started",
        "level": level(profile.theta) if complete else None,
        "band": band(profile.theta) if complete else None,
        "answeredCount": profile.answered_count if profile else 0,
        "recommendedExamId": str(exam.pk) if complete and exam else None,
    }
    if question:
        data["question"] = public_question(profile.user_id, "reading", question)
    if guest_result:
        data["guestResult"] = guest_result
    return response(data)


def overview(user_id, guest_result=None):
    profiles = {p.section: p for p in Ability.objects.filter(user_id=user_id)}
    result = combined_summary(*(summary(profiles.get(s), first_exam(s)) for s in ("reading", "listening")))
    if guest_result:
        if "level" in guest_result:  # Receipt from a reading-only session.
            guest_result = {"reading": guest_result, "listening": None, "topik": None}
        result["guestResult"] = guest_result
    return response(result)


@require_GET
@available
def my_abilities(request):
    if hasattr(request.user, "demo_access"):
        return response({"error": "demo_restricted"}, 403)
    return overview(request.user.pk)


@require_GET
@available
def my_reading_ability(request):
    if hasattr(request.user, "demo_access"):
        return response({"error": "demo_restricted"}, 403)
    profile = Ability.objects.filter(user=request.user, section="reading").first()
    return reading_state(profile, first_exam("reading") if profile and profile.placement_completed_at else None)


@require_POST
@available(public=True)
def start(request):
    return progress(request, answering=False)


@require_POST
@available(public=True)
def answer(request):
    return progress(request, answering=True)


def progress(request, *, answering):
    if hasattr(request.user, "demo_access"):
        return response({"error": "demo_restricted"}, 403)
    try:
        data = payload(request, {"version", "selectedOption"}, {"mode"}) if answering else payload(request, set(), {"claim", "mode"})
        combined = data.pop("mode", "reading")
        if combined not in ("reading", "combined") or ("claim" in data and data["claim"] is not True):
            raise ValueError
        combined = combined == "combined"
        if answering:
            option, version = data["selectedOption"], data["version"]
            if (type(option) is not int or not 1 <= option <= 4 or not isinstance(version, str)
                    or not re.fullmatch(r"[0-9a-f]{64}", version)):
                raise ValueError
    except ValueError:
        return response({"error": "invalid_request"}, 400)

    if not request.user.is_authenticated:
        if data.get("claim"):
            return response({"error": "login_required"}, 401)
        wait = record_attempt("guest_placement", request_subject(request), limit=60, window=3600)
        if wait:
            limited = response({"error": "rate_limited"}, 429)
            limited["Retry-After"] = str(wait)
            return limited
    try:
        with transaction.atomic(), event_batch(browser_client_id(request)) as track:
            if not request.user.is_authenticated or data.get("claim"):
                return guest_progress(request, data, combined, track)
            return member_progress(request, data, combined, track)
    except BankNotReady:
        return response({"error": "placement_unavailable"}, 503)


def matches(owner, section, revision, data):
    return constant_time_compare(version_for(owner, section, revision), data["version"])


def question_state(owner, section, question, count, combined):
    result = {"status": "in_progress", "answeredCount": count, "question": public_question(owner, section, question)}
    if combined:
        result["section"] = section
    return response(result)


def member_progress(request, data, combined, track):
    user_id = request.user.pk
    lock_learner(user_id)
    count = 0
    for section in ("reading", "listening") if combined else ("reading",):
        profile = Ability.objects.filter(user_id=user_id, section=section).first()
        if not profile and data:
            return response({"error": "placement_not_started"}, 409)
        if profile and profile.scale_version != SCALES[section].VERSION:
            raise BankNotReady
        rows = evidence(user_id, section) if profile else []
        # A retry of the last reading answer can arrive after listening has started.
        if data:
            for row in rows:
                if row.source == "placement" and matches(user_id, section, row.item_version, data):
                    if profile.placement_state.get(str(row.position)) != data["selectedOption"]:
                        return response({"error": "question_changed"}, 409)
                    data = {}
                    break
        if profile and profile.placement_completed_at:
            count += len(rows)
            continue
        exam = first_exam(section)
        questions = questions_for(exam)
        if not profile:
            profile = Ability(user_id=user_id, section=section, scale_version=SCALES[section].VERSION)
            rows = import_history(profile, exam)
            track("level_start", level_name=f"{section}_placement")
            refresh(profile, rows, track)
        position = next_position(section, rows)
        if data:
            if not position or not matches(user_id, section, questions[position]["snapshot"]["_itemVersion"], data):
                return response({"error": "question_changed"}, 409)
            row = graded_response(user_id, section, questions[position], data["selectedOption"], timezone.now())
            row.save()
            rows.append(row)
            profile.placement_state[str(position)] = data["selectedOption"]
            refresh(profile, rows, track)
            data = {}
            position = next_position(section, rows)
        count += len(rows)
        if position:
            if not combined:
                return reading_state(profile, exam, questions[position])
            return question_state(user_id, section, questions[position], count, combined)
    if data:
        return response({"error": "question_changed"}, 409)
    if combined:
        return response({"status": "completed", "answeredCount": count})
    return reading_state(profile, first_exam("reading"))


def save_guest(session, data):
    session.session_data = Session.objects.encode(data)
    session.save(update_fields=["session_data"])


def guest_progress(request, data, combined, track):
    # Keep 24-hour reading-only sessions usable across a deployment.
    claim = data.get("claim")
    legacy = not combined or (claim and not request.session.get("combined_placement"))
    pointer = "reading_placement" if legacy else "combined_placement"
    key = request.session.get(pointer)
    session = Session.objects.select_for_update().filter(pk=key, expire_date__gt=timezone.now()).first() if key else None
    saved = session.get_decoded() if session else {}
    if claim and saved.get("claimedBy") == request.user.pk:
        if combined:
            return overview(request.user.pk, saved.get("guestResult"))
        profile = Ability.objects.filter(user=request.user, section="reading").first()
        return reading_state(profile, first_exam("reading"), guest_result=saved.get("guestResult"))

    sections = ("reading",) if legacy else ("reading", "listening")
    version = "+".join(SCALES[s].VERSION for s in sections)
    if saved.get("scale") != version:
        if data:
            return response({"error": "placement_expired"}, 409)
        saved = {"scale": version, "answers": {}}
        session = Session.objects.create(session_key=secrets.token_hex(16), session_data=Session.objects.encode(saved),
                                         expire_date=timezone.now() + timedelta(hours=24))
        request.session[pointer] = session.pk
        track("level_start", level_name="reading_placement")

    count = 0
    attempts = {}
    for section in sections:
        exam = first_exam(section)
        questions = questions_for(exam)
        answers = saved["answers"] if legacy else saved["answers"].setdefault(section, {})
        rows = [graded_response(request.user.pk, section, questions[int(p)], option, datetime.fromisoformat(at))
                for p, (option, at) in answers.items()]
        position = next_position(section, rows)
        if claim and position:
            return response({"error": "placement_expired"}, 409)
        if data and not claim:
            submitted = next((p for p, q in questions.items()
                              if matches(session.pk, section, q["snapshot"]["_itemVersion"], data)), None)
            option = data["selectedOption"]
            if submitted and submitted == position:
                now = timezone.now()
                answers[str(position)] = [option, now.isoformat()]
                save_guest(session, saved)
                rows.append(graded_response(None, section, questions[position], option, now))
                position = next_position(section, rows)
                if not position:
                    track("level_end", level_name=f"{section}_placement", success=1)
                    if section == "reading" and combined:
                        track("level_start", level_name="listening_placement")
                data = {}
            elif submitted and str(submitted) in answers and answers[str(submitted)][0] == option:
                data = {}
            elif position or submitted:
                return response({"error": "question_changed"}, 409)
        count += len(rows)
        if position:
            return question_state(session.pk, section, questions[position], count, combined)
        attempts[section] = (exam, rows, answers)
    if claim:
        return claim_result(request, session, attempts, combined, track)
    if data:
        return response({"error": "question_changed"}, 409)
    return response({"status": "login_required", "answeredCount": count})


def separate_guest_result(attempts):
    results = {}
    for section, (exam, rows, _) in attempts.items():
        theta, _ = score(rows)
        if "listening" not in attempts:
            return {"level": level(theta), "band": band(theta)}
        results[section] = {
            "status": "completed", "level": level(theta), "initialLevel": level(theta), "band": band(theta),
            "expectedScore": projected_points(section, rows), "answeredCount": len(rows),
            "updatedAt": rows[-1].answered_at.isoformat(), "recommendedExamId": str(exam.pk),
        }
    return combined_summary(results["reading"], results["listening"])


def claim_result(request, session, attempts, combined, track):
    user_id = request.user.pk
    lock_learner(user_id)
    separate = False
    for section, (exam, rows, answers) in attempts.items():
        profile = Ability.objects.filter(user_id=user_id, section=section).first()
        if profile is None:
            profile = Ability(user_id=user_id, section=section, scale_version=SCALES[section].VERSION)
            previous = import_history(profile, exam)
            separate |= bool(previous)
            seen = {row.item_id for row in previous}
            new = [row for row in rows if row.item_id not in seen]
            for row in new:
                profile.placement_state[str(row.position)] = answers[str(row.position)][0]
            previous.extend(AbilityResponse.objects.bulk_create(new))
            refresh(profile, previous)
        else:
            separate = True

    # Overlap in either section requires a separate summary for both.
    guest_result = separate_guest_result(attempts) if separate else None
    save_guest(session, {"claimedBy": user_id, "guestResult": guest_result})
    track("ability_result_claim" if "listening" in attempts else "reading_result_claim")
    if combined:
        return overview(user_id, guest_result)
    return reading_state(profile, exam, guest_result=guest_result)
