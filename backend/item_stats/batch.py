from collections import Counter, defaultdict
from datetime import timezone as dt_timezone
from decimal import Decimal, ROUND_HALF_UP
from itertools import groupby
from operator import attrgetter
from uuid import NAMESPACE_URL, uuid5

from django.db import connection, transaction
from django.db.migrations.recorder import MigrationRecorder
from django.utils import timezone

from pbt.bank import BankNotReady, load_set
from pbt.models import AttemptItem, Exam
from pbt.services import is_answered

from .models import ItemStats
from .rasch import fit_rasch


def _read_responses(groups, as_of):
    # Select by recorded item ID even when Hub has since moved it to another set.
    catalog = {group: {pk: i for i, pk in enumerate(items)} for group, items in groups.items()}
    counts, correct_counts = Counter(), Counter()
    patterns = defaultdict(Counter)
    if not catalog:
        return counts, correct_counts, patterns
    attempts = AttemptItem.objects.filter(
        attempt__status="submitted", attempt__finalized_at__lt=as_of, is_correct__isnull=False,
        attempt__user__demo_access__isnull=True,
    ).select_related("attempt").only(
        "source_item_id", "snapshot", "selected_option", "selected_order", "is_correct",
        "attempt__section", "attempt__exam_format",
    ).order_by("attempt_id", "position").iterator(chunk_size=500)
    # One response pattern per attempt, including items from other rounds in the same section.
    key = attrgetter("attempt_id", "attempt.exam_format", "attempt.section")
    for (_, exam_format, section), answers in groupby(attempts, key=key):
        group = (exam_format, section)
        indices = catalog.get(group, {})
        seen = correct = 0
        for answer in answers:
            pk = answer.source_item_id
            if pk not in indices or not is_answered(answer):
                continue
            bit = 1 << indices[pk]
            if seen & bit:
                continue
            seen |= bit
            counts[pk] += 1
            if answer.is_correct:
                correct |= bit
                correct_counts[pk] += 1
        if correct and correct != seen:
            patterns[group][seen, correct] += 1
    return counts, correct_counts, patterns


def _save_group(group, items, counts, correct_counts, patterns, as_of):
    item_ids = list(items)
    components = []
    estimates = fit_rasch(patterns, len(item_ids), components=components)
    # A retry of the same cutoff and component must reproduce the same scale.
    cutoff = as_of.astimezone(dt_timezone.utc).isoformat()
    scale_ids = {}
    for component in components:
        members = ",".join(sorted(str(item_ids[i]) for i in component))
        scale = uuid5(NAMESPACE_URL, f"topiq:1pl:{group[0]}:{group[1]}:{cutoff}:{members}")
        scale_ids.update(dict.fromkeys(component, scale))
    existing = ItemStats.objects.in_bulk(item_ids)
    rows = []
    calibrated_at = timezone.now()
    for i, pk in enumerate(item_ids):
        row = existing.get(pk) or ItemStats(pk=pk)
        row.item_version = items[pk]
        if i in estimates:
            difficulty, sample_size = estimates[i]
            same_fit = (row.irt_scale_id == scale_ids[i] and row.irt_model == "1PL"
                        and row.irt_difficulty == difficulty and row.irt_response_count == sample_size)
            if not same_fit:
                row.irt_calibrated_at = calibrated_at
            row.irt_model = "1PL"
            row.irt_scale_id = scale_ids[i]
            row.irt_difficulty = difficulty
            row.irt_response_count = sample_size
            row.irt_discrimination = row.irt_guessing = None
        row.response_count = counts[pk]
        row.correct_rate = ((Decimal(100 * correct_counts[pk]) / counts[pk]).quantize(Decimal("0.01"), ROUND_HALF_UP)
                            if counts[pk] else None)
        row.stats_as_of = as_of
        rows.append(row)
    ItemStats.objects.bulk_create(
        rows, update_conflicts=True, unique_fields=["item_id"],
        update_fields=["item_version", "correct_rate", "response_count", "stats_as_of", "irt_model",
                       "irt_difficulty", "irt_discrimination", "irt_guessing", "irt_response_count", "irt_calibrated_at",
                       "irt_scale_id"],
    )
    return len(rows), len(estimates)


def rebuild_item_stats(as_of):
    if timezone.is_naive(as_of) or as_of > timezone.now():
        raise ValueError("The cutoff must be timezone-aware and in the past.")
    # The bank, finalized responses, and prior fits are read in one snapshot.
    # An overlapping manual run exits without writing.
    with transaction.atomic(durable=True):
        with connection.cursor() as cursor:
            cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            cursor.execute("SELECT pg_try_advisory_xact_lock(2026113001)")
            if not cursor.fetchone()[0]:
                raise ValueError("Another item statistics run is active.")
        if ItemStats.objects.filter(stats_as_of__gt=as_of).exists():
            raise ValueError("A newer cutoff has already been published.")
        if not MigrationRecorder(connection).migration_qs.filter(
            app="pbt", name="0009_attempt_finalized_at", applied__lt=as_of,
        ).exists():
            raise ValueError("The cutoff must be after deployment of the grading-time migration.")
        summary = Counter(items=0, responses=0, calibrated=0, unavailable_sets=0)
        groups = defaultdict(dict)
        for exam in Exam.objects.filter(section__in=["reading", "listening"]).order_by("id").iterator():
            try:
                questions = load_set(exam.source_set_id, exam.section, exam.exam_format)
            except BankNotReady:
                summary["unavailable_sets"] += 1
                continue
            groups[exam.exam_format, exam.section].update(
                (q["source_item_id"], q["snapshot"]["_itemVersion"]) for q in questions
            )
        counts, correct_counts, patterns = _read_responses(groups, as_of)
        summary["responses"] = sum(counts.values())
        for group, items in groups.items():
            total, calibrated = _save_group(group, items, counts, correct_counts, patterns[group], as_of)
            summary.update(items=total, calibrated=calibrated)
        return summary
