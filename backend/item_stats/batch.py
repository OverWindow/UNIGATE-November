from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from itertools import groupby

from django.db import connection, transaction
from django.db.migrations.recorder import MigrationRecorder
from django.utils import timezone

from pbt.bank import BankNotReady, load_set, response_matches_version
from pbt.models import AttemptItem, Exam
from pbt.services import is_answered

from .confirmed_responses import bind_confirmed_responses
from .models import ItemStats
from .rasch import fit_rasch


def _read_responses(forms, as_of):
    # Select by recorded item ID even when Hub has since moved it to another set.
    catalog = {q["source_item_id"]: (exam, i, q)
               for exam, questions in forms for i, q in enumerate(questions)}
    counts, correct_counts = Counter(), Counter()
    patterns = defaultdict(Counter)
    if not catalog:
        return counts, correct_counts, patterns
    attempts = AttemptItem.objects.filter(
        attempt__status="submitted", attempt__finalized_at__lt=as_of, is_correct__isnull=False,
    ).select_related("attempt").only(
        "source_item_id", "snapshot", "correct_answer", "selected_option", "selected_order",
        "is_correct", "attempt__started_at", "attempt__section", "attempt__exam_format",
    ).order_by("attempt_id", "position").iterator(chunk_size=500)
    for _, answers in groupby(attempts, key=lambda a: a.attempt_id):
        by_form = {}
        for answer in answers:
            pk = answer.source_item_id
            if pk not in catalog or not is_answered(answer):
                continue
            exam, i, question = catalog[pk]
            if (exam.exam_format, exam.section) != (answer.attempt.exam_format, answer.attempt.section):
                continue
            seen, correct = by_form.get(exam.pk, (0, 0))
            bit = 1 << i
            if seen & bit or not response_matches_version(answer, question, answer.attempt.started_at):
                continue
            seen |= bit
            counts[pk] += 1
            if answer.is_correct:
                correct |= bit
                correct_counts[pk] += 1
            by_form[exam.pk] = (seen, correct)
        for form_id, (seen, correct) in by_form.items():
            if correct and correct != seen:
                patterns[form_id][seen, correct] += 1
    return counts, correct_counts, patterns


def _save_form(questions, counts, correct_counts, patterns, as_of):
    estimates = fit_rasch(patterns, len(questions))
    existing = ItemStats.objects.in_bulk(q["source_item_id"] for q in questions)
    rows = []
    calibrated_at = timezone.now()
    for i, question in enumerate(questions):
        pk = question["source_item_id"]
        version = question["snapshot"]["_itemVersion"]
        prior = existing.get(pk)
        # A changed version must lose all previously calibrated parameters.
        row = prior if prior and prior.item_version == version else ItemStats(pk=pk, item_version=version)
        if i in estimates:
            difficulty, sample_size = estimates[i]
            same_fit = (row.stats_as_of == as_of and row.irt_model == "1PL"
                        and row.irt_difficulty == difficulty and row.irt_response_count == sample_size)
            if not same_fit:
                row.irt_calibrated_at = calibrated_at
            row.irt_model = "1PL"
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
                       "irt_difficulty", "irt_discrimination", "irt_guessing", "irt_response_count", "irt_calibrated_at"],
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
        forms = []
        for exam in Exam.objects.filter(section__in=["reading", "listening"]).order_by("id").iterator():
            try:
                questions = load_set(exam.source_set_id, exam.section, exam.exam_format, include_media_revisions=True)
            except BankNotReady:
                summary["unavailable_sets"] += 1
                continue
            forms.append((exam, questions))
        summary.update(bind_confirmed_responses(forms, as_of))
        counts, correct_counts, patterns = _read_responses(forms, as_of)
        summary["responses"] = sum(counts.values())
        for exam, questions in forms:
            items, calibrated = _save_form(questions, counts, correct_counts, patterns[exam.pk], as_of)
            summary.update(items=items, calibrated=calibrated)
        return summary
