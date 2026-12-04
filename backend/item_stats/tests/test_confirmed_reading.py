from unittest.mock import patch
from uuid import uuid4

from django.test import TransactionTestCase
from django.utils import timezone

from item_stats.batch import rebuild_item_stats
from item_stats.models import ItemStats
from pbt.bank import load_set
from pbt.models import Attempt, AttemptItem
from pbt.tests.test_core import BankFixtures


class ConfirmedReadingTests(BankFixtures, TransactionTestCase):
    def setUp(self):
        super().setUp()
        for group in ((19, 20), (21, 22), (23, 24), (42, 43), (44, 45), (46, 47), (48, 49, 50)):
            self.reading.items.filter(position__in=group).update(item_type=f"paired_{group[0]}")
        self.questions = {q["position"]: q for q in load_set(self.reading.pk, "reading")}

    def attempt(self, exam=None, **overrides):
        exam = exam or self.exam
        now = timezone.now()
        values = dict(exam=exam, exam_format=exam.exam_format, section=exam.section, user=self.user,
                      title=exam.title, mode="practice", status="submitted", started_at=now,
                      submitted_at=now, finalized_at=now)
        return Attempt.objects.create(**{**values, **overrides})

    def answer(self, attempt, position, option=2, **overrides):
        question = self.questions[position]
        snapshot = {k: v for k, v in question["snapshot"].items() if not k.startswith("_")}
        values = dict(question, snapshot=snapshot, selected_option=option, answered_at=attempt.started_at,
                      is_correct=option == question["correct_answer"])
        return AttemptItem.objects.create(attempt=attempt, **{**values, **overrides})

    def rebuild(self, approved, cutoff=None):
        with patch("item_stats.confirmed_responses.READING_CONFIRMED_AT", approved):
            return rebuild_item_stats(cutoff or timezone.now())

    def test_completed_answers_enter_real_batch_and_review_only_for_the_confirmed_revision(self):
        for n in range(12):
            attempt = self.attempt()
            image = self.answer(attempt, 10, 2 if n < 6 else 1)
            grouped = self.answer(attempt, 19, 1 if n < 6 else 2)
        original = grouped.snapshot.copy()
        approved = timezone.now()
        cutoff = timezone.now()
        summary = self.rebuild(approved, cutoff)
        grouped.refresh_from_db()
        version = self.questions[19]["snapshot"]["_itemVersion"]
        self.assertEqual(grouped.snapshot, {**original, "_confirmedStatsVersion": version})

        self.assertEqual((summary["responses"], summary["calibrated"]), (24, 2))
        for pk in (image.source_item_id, grouped.source_item_id):
            stats = ItemStats.objects.get(pk=pk)
            self.assertEqual((stats.response_count, stats.correct_rate, stats.irt_response_count), (12, 50, 12))
        result = self.client.get(f"/api/pbt/attempts/{attempt.pk}/result/")
        self.assertEqual(result.status_code, 200)
        row = next(q for q in result.json()["items"] if q["position"] == 19)
        self.assertEqual(row["stats"]["responseCount"], 12)
        self.assertNotIn("_confirmedStatsVersion", row)
        self.assertEqual(self.rebuild(approved, cutoff)["responses"], summary["responses"])

        self.reading.items.filter(position=20).update(correct_answer=1, updated_at=timezone.now())
        self.assertEqual(self.rebuild(approved)["responses"], 12)
        self.assertEqual(ItemStats.objects.get(pk=grouped.source_item_id).response_count, 0)
        grouped.refresh_from_db()
        self.assertEqual(grouped.snapshot["_confirmedStatsVersion"], version)

    def test_only_approved_positions_with_consistent_graded_answers_are_bound(self):
        accepted = (10, *range(19, 25), *range(42, 51))
        attempt = self.attempt()
        for position in range(1, 51):
            self.answer(attempt, position)
        pending = self.attempt(status="in_progress", finalized_at=None, submitted_at=None)
        self.answer(pending, 10)
        self.answer(self.attempt(self.listen_exam), 10)
        self.answer(self.attempt(exam_format="ibt"), 10)
        other = self.attempt()
        self.answer(other, 10, None)
        self.answer(other, 19, correct_answer=1)
        self.answer(other, 20, source_item_id=uuid4())
        self.answer(other, 21, is_correct=None)
        self.answer(other, 22, source_item_id=self.questions[23]["source_item_id"])
        self.answer(other, 23, snapshot={**self.questions[23]["snapshot"], "_itemVersion": "f" * 64})
        sparse = self.answer(other, 24)
        sparse.snapshot["_answerOnly"] = True
        sparse.save(update_fields=["snapshot"])
        client_unconfirmed = self.answer(other, 42, snapshot={
            **self.questions[42]["snapshot"], "_answerOnly": True, "_versionUnconfirmed": True,
        })
        approved = timezone.now()
        self.answer(self.attempt(), 10)
        self.rebuild(approved)
        bound = AttemptItem.objects.filter(snapshot__has_key="_confirmedStatsVersion")
        self.assertEqual(set(bound.filter(attempt=attempt).values_list("position", flat=True)), set(accepted))
        self.assertEqual(set(bound.exclude(attempt=attempt).values_list("pk", flat=True)),
                         {sparse.pk, client_unconfirmed.pk})

    def test_retry_unavailable_form_preserves_the_revision_at_confirmation(self):
        attempt = self.attempt()
        image = self.answer(attempt, 10)
        grouped = self.answer(attempt, 19)
        unchanged = self.answer(attempt, 44)
        approved = timezone.now()
        self.reading.review_status = "draft"
        self.reading.save(update_fields=["review_status"])
        self.assertEqual(self.rebuild(approved)["responses"], 0)

        self.reading.review_status = "reviewed"
        self.reading.save(update_fields=["review_status"])
        self.reading.items.filter(position=20).update(correct_answer=1, updated_at=timezone.now())
        images = self.reading.items.get(position=10).visual_assets
        replacement = images.get(is_current=True)
        images.update(is_current=False)
        replacement.pk = uuid4()
        replacement.file_sha256 = "a" * 64
        replacement.created_at = timezone.now()
        replacement.save(force_insert=True)
        self.assertEqual(self.rebuild(approved)["responses"], 1)
        for row, expected in ((image, False), (grouped, False), (unchanged, True)):
            row.refresh_from_db()
            self.assertEqual("_confirmedStatsVersion" in row.snapshot, expected)

    def test_chart_file_replaced_in_place_before_first_batch(self):
        assets = self.reading.items.get(position=10).visual_assets
        original_hash = "a" * 64
        assets.update(storage_url=f"https://example.invalid/{original_hash}.png", file_sha256=original_hash)
        self.questions = {q["position"]: q for q in load_set(self.reading.pk, "reading")}
        answered = self.answer(self.attempt(), 10)
        waiting = self.answer(self.attempt(), 10)
        approved = timezone.now()
        self.assertEqual(self.rebuild(approved, waiting.attempt.finalized_at)["responses"], 1)
        assets.update(file_sha256="b" * 64)
        self.assertEqual(self.rebuild(approved)["responses"], 0)
        answered.refresh_from_db()
        waiting.refresh_from_db()
        self.assertIn("_confirmedStatsVersion", answered.snapshot)
        self.assertNotIn("_confirmedStatsVersion", waiting.snapshot)
