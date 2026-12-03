from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch
from uuid import uuid4

from django.test import TransactionTestCase
from django.utils import timezone

from pbt.bank import load_set
from pbt.models import Attempt, AttemptItem, Exam
from pbt.tests.test_core import BankFixtures

from item_stats.batch import rebuild_item_stats
from item_stats.models import ItemStats
from item_stats.services import exam_stats_for_versions


class BatchTests(BankFixtures, TransactionTestCase):
    def test_rates_cutoff_calibration_retry_and_version_change(self):
        questions = load_set(self.reading.pk, "reading")
        with self.assertRaisesRegex(ValueError, "grading-time migration"):
            rebuild_item_stats(timezone.now() - timedelta(days=3650))
        former_exam = Exam.objects.create(source_set_id=uuid4(), title="Former set", section="reading", display_order=3)

        def answer(options, finalized, exam):
            attempt = Attempt.objects.create(exam=exam, section="reading", user=self.user,
                mode="practice", status="submitted", started_at=finalized - timedelta(seconds=1),
                submitted_at=finalized, finalized_at=finalized, title="Synthetic")
            AttemptItem.objects.bulk_create([
                AttemptItem(attempt=attempt, **questions[i], selected_option=option,
                            is_correct=option == questions[i]["correct_answer"])
                for i, option in enumerate(options)
            ])

        for i in range(16):
            answer([2, 1, 1, None] if i < 12 else [1, 2, 1, None], timezone.now(), former_exam if i == 0 else self.exam)
        cutoff = timezone.now()
        answer([2, 2, 2, 2], cutoff, self.exam)  # Exactly at the boundary belongs to the next run.
        summary = rebuild_item_stats(cutoff)
        self.assertEqual(summary["responses"], 48)
        self.assertEqual(summary["calibrated"], 2)
        ids = [q["source_item_id"] for q in questions[:4]]
        rows = ItemStats.objects.in_bulk(ids)
        self.assertEqual([(rows[k].correct_rate, rows[k].response_count) for k in ids],
                         [(Decimal("75"), 16), (Decimal("25"), 16), (Decimal("0"), 16), (None, 0)])
        calibrated_at = rows[ids[0]].irt_calibrated_at
        self.assertIsNotNone(calibrated_at)
        self.assertEqual(rows[ids[0]].irt_response_count, 16)
        self.assertIsNone(rows[ids[0]].irt_discrimination)
        self.assertIsNone(rows[ids[0]].irt_guessing)
        self.assertEqual(rebuild_item_stats(cutoff), summary)
        self.assertEqual(ItemStats.objects.get(pk=ids[0]).irt_calibrated_at, calibrated_at)
        with self.assertRaisesRegex(ValueError, "newer cutoff"):
            rebuild_item_stats(cutoff - timedelta(microseconds=1))
        with patch("item_stats.batch.fit_rasch", return_value={}):
            rebuild_item_stats(timezone.now())
        row = ItemStats.objects.get(pk=ids[0])
        self.assertEqual((row.irt_calibrated_at, row.irt_response_count), (calibrated_at, 16))
        self.assertEqual(row.response_count, 17)

        old = questions[0]["snapshot"]["_itemVersion"]
        self.reading.items.filter(pk=ids[0]).update(correct_answer=1, updated_at=timezone.now())
        new = load_set(self.reading.pk, "reading")[0]["snapshot"]["_itemVersion"]
        with self.assertNumQueries(1):
            self.assertEqual(exam_stats_for_versions({ids[0]: new, ids[1]: "mismatch"}), {})
        rebuild_item_stats(timezone.now())
        row.refresh_from_db()
        self.assertNotEqual(old, row.item_version)
        self.assertEqual((row.correct_rate, row.response_count, row.irt_model, row.irt_calibrated_at),
                         (None, 0, None, None))
