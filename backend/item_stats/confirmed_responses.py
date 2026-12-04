import re
from collections import defaultdict
from datetime import datetime
from itertools import batched
from pathlib import PurePosixPath
from urllib.parse import urlsplit

from django.db.models import Q

from pbt.bank import media_url
from pbt.models import AttemptItem
from question_bank.models import ItemAudioBinding, VisualAsset


# The bank owner confirmed the historical presentations separately for each section.
READING_CONFIRMED_AT = datetime.fromisoformat("2026-12-04T02:27:41+09:00")
LISTENING_CONFIRMED_AT = datetime.fromisoformat("2026-12-05T02:16:31+09:00")
READING_POSITIONS = (10, *range(19, 25), *range(42, 51))


def _media_urls(snapshot):
    urls = dict(snapshot.get("visuals") or {})
    for key, field in (("audio", "audioUrl"), ("material", "materialUrl")):
        if snapshot.get(field):
            urls[key] = snapshot[field]
    return urls


def _file_hash_in_url(url):
    name = PurePosixPath(urlsplit(media_url(url)).path).stem.lower()
    return name if re.fullmatch(r"[0-9a-f]{64}", name) else None


def _revised_after_confirmation(question, confirmed_at):
    if question["last_revision"] > confirmed_at:
        return True
    # An asset's bytes can change in place while its URL and creation date stay fixed.
    urls = _media_urls(question["snapshot"])
    for key, file_hash in question["media_hashes"].items():
        named_hash = _file_hash_in_url(urls.get(key))
        if named_hash and file_hash and named_hash != file_hash.lower():
            return True
    return False


def _listening_media_history(item_ids, confirmed_at):
    # Inactive bindings and assets retain the byte identity behind older, opaque URLs.
    history = defaultdict(set)
    audio = ItemAudioBinding.objects.filter(
        item_id__in=item_ids, created_at__lte=confirmed_at, audio_asset__created_at__lte=confirmed_at,
    ).values_list("item_id", "audio_asset__storage_url", "audio_asset__file_sha256")
    for pk, url, digest in audio.iterator():
        history[pk, "audio", url].add(digest.lower() if digest else None)
    images = VisualAsset.objects.filter(item_id__in=item_ids, created_at__lte=confirmed_at).values_list(
        "item_id", "visual_role", "option_number", "storage_url", "file_sha256",
    )
    for pk, role, option, url, digest in images.iterator():
        if role in ("choice", "material"):
            key = str(option) if role == "choice" else "material"
            history[pk, key, url].add(digest.lower() if digest else None)
    return history


def _same_media(snapshot, question, section, history):
    old_urls = _media_urls(snapshot)
    current_urls = _media_urls(question["snapshot"])
    if old_urls.keys() != current_urls.keys():
        return False
    for key, url in current_urls.items():
        file_hash = question["media_hashes"].get(key)
        old_url = media_url(old_urls[key])
        old_hash = _file_hash_in_url(old_url)
        if file_hash and (old_hash or section == "reading"):
            if old_hash != file_hash.lower():
                return False
        else:
            known = history.get((question["source_item_id"], key, old_url), set())
            if old_url == url:
                if len(known - {None}) > 1:
                    return False
            elif not file_hash or known != {file_hash.lower()}:
                return False
    return True


def _matches_confirmation(answer, question, section, history):
    if (answer.source_item_id != question["source_item_id"] or answer.position != question["position"]
            or answer.correct_answer != question["correct_answer"]):
        return False
    saved = answer.snapshot.get("_confirmedStatsVersion") or answer.snapshot.get("_itemVersion")
    if saved:
        return saved == question["snapshot"]["_itemVersion"]
    return (section == "reading" and answer.position != 10) or _same_media(answer.snapshot, question, section, history)


def _stored_group_leaders(answers, leaders):
    followers = [a for a in answers if a.source_item_id in leaders]
    if not followers:
        return {}
    rows = AttemptItem.objects.filter(
        attempt_id__in={a.attempt_id for a in followers},
        position__in={leaders[a.source_item_id]["position"] for a in followers},
    ).only("attempt", "position", "source_item_id", "correct_answer", "snapshot")
    return {(row.attempt_id, row.position): row for row in rows}


def _bind_section(forms, section, positions, confirmed_at, as_of):
    section_forms = [questions for exam, questions in forms if (exam.exam_format, exam.section) == ("pbt", section)]
    pending = AttemptItem.objects.filter(
        attempt__exam_format="pbt", attempt__section=section, attempt__status="submitted",
        attempt__finalized_at__lte=confirmed_at, attempt__finalized_at__lt=as_of,
        position__in=positions, selected_option__isnull=False, is_correct__isnull=False,
    ).exclude(snapshot__has_key="_confirmedStatsVersion").filter(
        ~Q(snapshot__has_key="_itemVersion") | Q(snapshot___itemVersion=None)
        | Q(snapshot___itemVersion="") | Q(snapshot___versionUnconfirmed=True)
    )
    if not section_forms or not pending.exists():
        return 0

    approved = {}
    leaders = {}
    for questions in section_forms:
        # One revised member, image or recording changes the whole group's version.
        revised = {q["source_item_id"] for q in questions if _revised_after_confirmation(q, confirmed_at)}
        revised_groups = {q["snapshot"]["groupId"] for q in questions
                          if q["source_item_id"] in revised and q["snapshot"]["groupId"]}
        first_by_group = {}
        for question in questions:
            pk = question["source_item_id"]
            group = question["snapshot"]["groupId"]
            if question["position"] in positions and pk not in revised and group not in revised_groups:
                approved[pk] = question
                if section == "listening" and group:
                    leader = first_by_group.setdefault(group, question)
                    if leader is not question:
                        leaders[pk] = leader

    bound = 0
    pending = pending.filter(source_item_id__in=approved)
    history = {}
    if section == "listening":
        items = set(pending.order_by().values_list("source_item_id", flat=True).distinct())
        leader_ids = {leaders[pk]["source_item_id"] for pk in items if pk in leaders}
        history = _listening_media_history(items | leader_ids, confirmed_at)
    answers = pending.only("attempt", "position", "source_item_id", "correct_answer", "snapshot").order_by("attempt_id", "position")
    for chunk in batched(answers.iterator(chunk_size=300), 300):
        stored_leaders = _stored_group_leaders(chunk, leaders)
        rows = []
        for answer in chunk:
            question = approved[answer.source_item_id]
            if not _matches_confirmation(answer, question, section, history):
                continue
            # The player uses the first member's audio, even when only a later member was answered.
            leader = leaders.get(answer.source_item_id)
            if leader:
                stored = stored_leaders.get((answer.attempt_id, leader["position"]))
                if stored and not _matches_confirmation(stored, leader, section, history):
                    continue
            answer.snapshot["_confirmedStatsVersion"] = question["snapshot"]["_itemVersion"]
            rows.append(answer)
        if rows:
            bound += AttemptItem.objects.bulk_update(rows, ["snapshot"])
    return bound


def bind_confirmed_responses(forms, as_of):
    return {
        "confirmed_reading_responses": _bind_section(forms, "reading", READING_POSITIONS, READING_CONFIRMED_AT, as_of),
        "confirmed_listening_responses": _bind_section(forms, "listening", range(1, 51), LISTENING_CONFIRMED_AT, as_of),
    }
