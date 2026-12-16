"""Each section has its own calibration and first-response history."""
from django.contrib.auth import get_user_model
from django.utils import timezone

from accounts.analytics import browser_client_id, track_after_commit
from accounts.models import DemoAccess
from item_stats import listening_scale, reading_scale
from item_stats.reading import band, estimate, expected_score, level, topik_grade
from .models import Ability, AbilityResponse, AttemptItem


WINDOW = 20
SCALES = {"reading": reading_scale, "listening": listening_scale}
PLACEMENT = {"reading": (7, 32, 26), "listening": (7, 14, 9)}


def lock_learner(user_id):
    # Also serialize a first start racing a submission before the profile exists.
    get_user_model().objects.select_for_update(no_key=True).only("pk").get(pk=user_id)


def difficulty(section, position, item_id, snapshot):
    row = SCALES[section].ITEMS.get(position)
    version = snapshot.get("_itemVersion")
    if not row or not version or snapshot.get("_versionUnconfirmed"):
        return None
    if reading_scale.fingerprint(item_id, version) != row[0]:
        return None
    return row[1]


def evidence(user_id, section):
    return list(AbilityResponse.objects.filter(user_id=user_id, section=section).order_by("pk"))


def next_position(section, rows):
    answers = {row.position: row.is_correct for row in rows}
    first, second, extra = PLACEMENT[section]
    for position in (first, second):
        if position not in answers:
            return position
    if answers[first] == answers[second] and extra not in answers:
        return extra
    return None


def recent_answers(rows):
    recent = sorted(rows, key=lambda row: (row.answered_at, row.pk))[-WINDOW:]
    return [(row.difficulty, row.is_correct) for row in recent]


def score(rows):
    return estimate(recent_answers(rows))


def projected_points(section, rows):
    return expected_score(recent_answers(rows), (b for _, b in SCALES[section].ITEMS.values()))


def summary(profile, exam):
    complete = profile is not None and profile.placement_completed_at is not None
    points = None
    if complete and profile.scale_version == SCALES[profile.section].VERSION:
        rows = evidence(profile.user_id, profile.section)
        if rows:
            points = projected_points(profile.section, rows)
    return {
        "status": "completed" if complete else "in_progress" if profile else "not_started",
        "level": level(profile.theta) if complete else None,
        "initialLevel": level(profile.initial_theta) if complete else None,
        "band": band(profile.theta) if complete else None,
        "expectedScore": points,
        "answeredCount": profile.answered_count if profile else 0,
        "recommendedExamId": str(exam.pk) if exam else None,
        "updatedAt": profile.updated_at.isoformat() if profile else None,
    }


def combined_summary(reading, listening):
    result = {"reading": reading, "listening": listening, "topik": None}
    if reading["expectedScore"] is not None and listening["expectedScore"] is not None:
        total = reading["expectedScore"] + listening["expectedScore"]
        # Illustrative writing scores, not a prediction of the learner's writing.
        result["topik"] = {"scoreSum": total, "minGrade": topik_grade(total + 30), "maxGrade": topik_grade(total + 60)}
    return result


def refresh(profile, rows, request):
    profile.answered_count = len(rows)
    if next_position(profile.section, rows) is None:
        profile.theta, profile.posterior_sd = score(rows)
        if profile.placement_completed_at is None:
            profile.initial_theta = profile.theta
            profile.placement_completed_at = timezone.now()
            profile.placement_state["initialCount"] = len(rows)
            if request:
                track_after_commit(browser_client_id(request), "level_end", level_name=f"{profile.section}_placement", success=1)
        elif request:
            track_after_commit(browser_client_id(request), f"{profile.section}_ability_update")
    profile.save()


def add_exam_answers(profile, rows, items):
    seen = {row.item_id for row in rows}
    new = []
    for item in items:
        if item.source_item_id in seen or item.selected_option is None or item.is_correct is None:
            continue
        value = difficulty(profile.section, item.position, item.source_item_id, item.snapshot)
        if value is None:
            continue
        answered_at = item.answered_at or item.attempt.submitted_at or item.attempt.finalized_at
        if not answered_at:
            continue
        seen.add(item.source_item_id)
        new.append(AbilityResponse(
            user_id=profile.user_id, section=profile.section, item_id=item.source_item_id, item_version=item.snapshot["_itemVersion"],
            position=item.position, difficulty=value, is_correct=item.is_correct, source="exam",
            attempt_id=item.attempt_id, answered_at=answered_at,
        ))
    if new:
        rows.extend(AbilityResponse.objects.bulk_create(new))
    return bool(new)


def import_history(profile, exam):
    items = AttemptItem.objects.filter(
        attempt__user_id=profile.user_id, attempt__exam=exam, attempt__status="submitted",
        attempt__section=profile.section, attempt__exam_format="pbt", selected_option__isnull=False,
        is_correct__isnull=False,
    ).select_related("attempt").only(
        "position", "source_item_id", "snapshot", "selected_option", "is_correct", "answered_at",
        "attempt__finalized_at", "attempt__submitted_at",
    ).order_by("attempt__finalized_at", "attempt__submitted_at", "pk")
    rows = []
    add_exam_answers(profile, rows, items.iterator(chunk_size=100))
    return rows


def apply_attempt(attempt, items, request):
    # finalize() holds the attempt lock. Only users who started placement opt in.
    if not items or attempt.exam.display_order != 1:
        return
    lock_learner(attempt.user_id)
    profile = Ability.objects.filter(user_id=attempt.user_id, section=attempt.section,
                                     scale_version=SCALES[attempt.section].VERSION).first()
    if not profile or DemoAccess.objects.filter(user_id=attempt.user_id).exists():
        return
    rows = evidence(attempt.user_id, attempt.section)
    if add_exam_answers(profile, rows, items):
        refresh(profile, rows, request)


def attempt_change(attempt):
    # Replay the immutable prefix so later submissions cannot change a past result.
    profile = Ability.objects.filter(user_id=attempt.user_id, section=attempt.section, placement_completed_at__isnull=False).first()
    if not profile:
        return None
    rows = evidence(attempt.user_id, attempt.section)
    indices = [i for i, row in enumerate(rows) if row.attempt_id == attempt.pk]
    if not indices or indices[0] < profile.placement_state["initialCount"]:
        return None
    before = score(rows[:indices[0]])[0]
    after = score(rows[:indices[-1] + 1])[0]
    return {"before": level(before), "after": level(after), "addedCount": len(indices)}
