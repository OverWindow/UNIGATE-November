"""Read and normalize Hub content; never write to the question bank."""
import hashlib
import json
from collections import defaultdict
from datetime import datetime
from urllib.parse import urlsplit

from django.db.models import Prefetch
from django.utils.crypto import salted_hmac

from question_bank.models import Item, ItemAudioBinding, QuestionSet, VisualAsset
from .formats import EXAM_FORMATS
from .sentence_order import sentence_material


class BankNotReady(Exception):
    pass


def text(value):
    return value if isinstance(value, str) else ""


def media_url(value):
    value = text(value)
    try:
        parsed = urlsplit(value)
        return value if parsed.scheme in ("https", "http") and parsed.netloc and not parsed.username and not parsed.password else ""
    except ValueError:
        return ""


def load_set(set_id, section, exam_format="pbt", *, include_media_revisions=False):
    return list(_load_questions(set_id, section, exam_format, include_media_revisions=include_media_revisions).values())


def load_question(set_id, section, exam_format, position):
    return _load_questions(set_id, section, exam_format, position)[position]


def public_version(snapshot):
    version = snapshot.get("_itemVersion")
    if version:
        # Keep the stored revision stable across key rotations and the answer opaque on the wire.
        return salted_hmac("pbt.shown-question", version, algorithm="sha256").hexdigest()
    return None


def _digest(fields):
    data = json.dumps(fields, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(data.encode()).hexdigest()


def mixed_group_positions(items):
    # Resume can combine frozen answers with freshly loaded group members. The
    # exam page shares the first member's material/audio across the whole group.
    groups = defaultdict(list)
    for item in items:
        group = item.snapshot.get("groupId")
        if group is None and item.snapshot.get("itemType", "").startswith("paired_"):
            group = item.snapshot["itemType"]
        if group:
            groups[group].append(item)
    mixed = set()
    for members in groups.values():
        shown = _digest([member.snapshot.get("_memberVersion") for member in members])
        mixed.update(member.position for member in members if member.snapshot.get("_groupVersion") != shown)
    return mixed


def response_matches_version(item, question, started_at):
    if item.source_item_id != question["source_item_id"]:
        return False
    current = question["snapshot"]
    confirmed = item.snapshot.get("_confirmedStatsVersion")
    if confirmed:
        return confirmed == current["_itemVersion"]
    if item.snapshot.get("_versionUnconfirmed"):
        return False
    saved_version = item.snapshot.get("_itemVersion")
    if saved_version:
        return saved_version == current["_itemVersion"]
    # A legacy row cannot prove the shared group stimulus or the bytes behind a media URL.
    if current.get("groupId") or current["audioUrl"] or current["visuals"] or current["materialUrl"]:
        return False
    return (
        started_at >= datetime.fromisoformat(current["_revisionAt"])
        and item.correct_answer == question["correct_answer"]
        and {k: v for k, v in item.snapshot.items() if not k.startswith("_")}
        == {k: v for k, v in current.items() if not k.startswith("_")}
    )


def _load_questions(set_id, section, exam_format, position=None, *, include_media_revisions=False):
    if not QuestionSet.objects.filter(pk=set_id, exam_format=exam_format, section=section,
            review_status__in=["reviewed", "pilot", "active"], published_at__isnull=False).exists():
        raise BankNotReady("set_unavailable")
    count = EXAM_FORMATS[exam_format]["question_count"]
    positions = list(range(1, count + 1))
    pair_starts = range(15 if section == "listening" else 23, count, 2) if exam_format == "ibt" else ()
    source = Item.objects.filter(set_id=set_id).order_by("position")
    if position is not None:
        # Group members are needed to identify the same shared material as the exam page.
        layout = list(source.values_list("position", "item_type"))
        if position not in positions or [pos for pos, _ in layout] != positions:
            raise BankNotReady(f"requires_{count}_questions")
        positions = [position]
        if position in pair_starts:
            positions = [position, position + 1]
        elif position - 1 in pair_starts:
            positions = [position - 1, position]
        elif exam_format == "pbt":
            item_type = layout[position - 1][1]
            if item_type.startswith("paired_"):
                positions = [pos for pos, kind in layout if kind == item_type]
        source = source.filter(position__in=positions)
    items = list(source.prefetch_related(
        Prefetch("visual_assets", queryset=VisualAsset.objects.filter(is_current=True).order_by("created_at", "visual_asset_id")),
        Prefetch("audio_bindings", queryset=ItemAudioBinding.objects.filter(is_current=True, audio_asset__deleted_at__isnull=True).select_related("audio_asset").order_by("created_at", "binding_id")),
    ))
    if [item.position for item in items] != positions:
        raise BankNotReady(f"requires_{count}_questions")
    result = {}
    for item in items:
        if item.exam_format != exam_format or item.section != section or item.review_status not in ("reviewed", "pilot", "active") or item.correct_answer not in (1, 2, 3, 4):
            raise BankNotReady("invalid_question")
        content = item.content_json if isinstance(item.content_json, dict) else {}
        choices = item.choices
        if not isinstance(choices, list) or len(choices) != 4 or not all(isinstance(c, str) for c in choices):
            choices = content.get("choices")
        visuals = {}
        material = ""
        media_versions = {}
        last_revision = item.updated_at
        for asset in item.visual_assets.all():
            if asset.content_hash != item.content_hash:
                continue
            url = media_url(asset.storage_url)
            if asset.visual_role == "choice" and asset.option_number in (1, 2, 3, 4) and url:
                visuals[str(asset.option_number)] = url
                media_versions[str(asset.option_number)] = [str(asset.pk), asset.file_sha256]
                last_revision = max(last_revision, asset.created_at)
            elif asset.visual_role == "material" and url:
                material = url
                media_versions["material"] = [str(asset.pk), asset.file_sha256]
                last_revision = max(last_revision, asset.created_at)
        is_visual = section == "listening" and item.item_type in ("visual_scene", "visual_chart", "ibt_visual_scene", "ibt_visual_chart")
        if is_visual:
            if len(visuals) != 4:
                raise BankNotReady("missing_choice_images")
            choices = ["", "", "", ""]
        elif not isinstance(choices, list) or len(choices) != 4 or not all(isinstance(c, str) and c.strip() for c in choices):
            raise BankNotReady("invalid_choices")
        audio_url = ""
        for binding in item.audio_bindings.all():
            if section == "listening" and binding.content_hash == item.content_hash:
                audio_url = media_url(binding.audio_asset.storage_url)
                media_versions["audio"] = [str(binding.pk), str(binding.audio_asset_id), binding.audio_asset.file_sha256]
                last_revision = max(last_revision, binding.created_at, binding.audio_asset.created_at)
        if section == "listening" and not audio_url:
            raise BankNotReady("missing_audio")
        material_positions = (4, 5, 6, 7) if exam_format == "ibt" else (10,)
        if section == "reading" and item.position in material_positions and not material:
            raise BankNotReady("missing_material_image")
        listening = section == "listening"
        prompt = text(content.get("question_prompt"))
        if not prompt:
            prompt = {"grammar_blank": "( )에 들어갈 말로 가장 알맞은 것을 고르십시오.", "similar_expression": "밑줄 친 부분과 의미가 가장 비슷한 것을 고르십시오."}.get(item.item_type, "다음을 듣고 물음에 답하십시오." if listening else "다음을 읽고 물음에 답하십시오.")
        turns = content.get("dialogue_turns", [])
        transcript = "\n".join(f"{text(t.get('speaker'))}: {text(t.get('text'))}" for t in turns if isinstance(t, dict)) if isinstance(turns, list) else ""
        # Whitelist presentation fields: content_json also contains answers and scripts.
        snapshot = {
            "itemType": item.item_type, "prompt": prompt,
            "groupId": item.item_type if exam_format == "pbt" and item.item_type.startswith("paired_") else None,
            "passage": "" if listening else (text(content.get("passage"))
                or (text(content.get("stem")) if exam_format == "ibt" else "") or item.stem),
            "auxiliary": "" if listening else text(content.get("auxiliary_text")),
            "highlight": "" if listening else text(content.get("highlight_text")),
            "choices": choices, "visuals": visuals, "materialUrl": material,
            "audioUrl": audio_url if listening else "",
        }
        if exam_format == "ibt" and not listening and item.item_type == "ibt_sentence_order":
            try:
                sentences = sentence_material(snapshot["passage"].removesuffix(prompt).strip(), choices)
            except ValueError:
                raise BankNotReady("invalid_sentence_order") from None
            snapshot.update(answerMode="sentence_order", sentences=sentences,
                            prompt="다음 문장들을 순서에 맞게 배열하십시오.")
        revision_at = item.updated_at.isoformat()
        version_fields = [str(item.pk), exam_format, section, item.position, revision_at, item.content_hash,
                          snapshot, item.correct_answer, media_versions]
        snapshot["_itemVersion"] = _digest(version_fields)
        snapshot["_revisionAt"] = revision_at
        result[item.position] = {"position": item.position, "source_item_id": item.pk, "snapshot": snapshot,
                                 "correct_answer": item.correct_answer, "explanation": item.explanation,
                                 "points": 1 if exam_format == "ibt" else 2,
                                 "transcript": (transcript or item.stem) if listening else ""}
        if include_media_revisions:
            # Batch-only evidence from the assets actually used for this presentation.
            result[item.position]["last_revision"] = last_revision
            result[item.position]["media_hashes"] = {key: ids[-1] for key, ids in media_versions.items()}
    for start in pair_starts:
        if start in result:
            first, second = result[start]["snapshot"], result[start + 1]["snapshot"]
            shared_field = "audioUrl" if section == "listening" else "passage"
            if first["itemType"] != second["itemType"] or not first[shared_field] or first[shared_field] != second[shared_field]:
                raise BankNotReady("invalid_question_group")
            first["groupId"] = second["groupId"] = f"ibt-{section}-{start}"
    groups = defaultdict(list)
    for question in result.values():
        snapshot = question["snapshot"]
        if snapshot["groupId"]:
            groups[snapshot["groupId"]].append(snapshot)
    for members in groups.values():
        group_version = _digest([member["_itemVersion"] for member in members])
        for member in members:
            member["_memberVersion"] = member["_itemVersion"]
            member["_groupVersion"] = group_version
            member["_itemVersion"] = _digest([member["_memberVersion"], group_version])
    return result
