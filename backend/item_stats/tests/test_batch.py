from datetime import timedelta, timezone as dt_timezone
from decimal import Decimal
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TransactionTestCase
from django.utils import timezone

from accounts.models import DemoAccess
from pbt.bank import load_set
from pbt.models import Attempt, AttemptItem, Exam
from pbt.tests.test_core import BankFixtures

from item_stats.batch import rebuild_item_stats
from item_stats.models import ItemStats


class BatchTests(BankFixtures, TransactionTestCase):
    def make_attempt(self, exam, finalized, **overrides):
        fields = dict(exam=exam, section=exam.section, exam_format=exam.exam_format, user=self.user,
                      mode="practice", status="submitted", started_at=finalized - timedelta(seconds=1),
                      submitted_at=finalized, finalized_at=finalized, title=exam.title)
        return Attempt.objects.create(**{**fields, **overrides})

    def answer_pair(self, exam, first, second, *, times=10):
        for n in range(times):
            attempt = self.make_attempt(exam, timezone.now())
            for index, question in enumerate((first, second)):
                correct = n % 2 == index
                AttemptItem.objects.create(attempt=attempt, **{**question, "position": index + 1},
                                           selected_option=2 if correct else 1, is_correct=correct)

    def test_cross_round_responses_in_each_format_and_section(self):
        pairs = []
        for exam_format in ("pbt", "ibt"):
            for section in ("reading", "listening"):
                exam, _ = Exam.objects.get_or_create(
                    exam_format=exam_format, section=section, display_order=1,
                    defaults={"source_set_id": lambda: self.make_set(section, exam_format).pk, "title": "First"},
                )
                other = self.make_set(section, exam_format)
                Exam.objects.create(source_set_id=other.pk, exam_format=exam_format, section=section,
                                    display_order=2, title="Second")
                first = load_set(exam.source_set_id, section, exam_format)[0]
                second = load_set(other.pk, section, exam_format)[0]
                self.answer_pair(exam, first, second)
                pairs.append((first["source_item_id"], second["source_item_id"]))

        summary = rebuild_item_stats(timezone.now())
        self.assertEqual((summary["items"], summary["responses"], summary["calibrated"]), (320, 80, 8))
        rows = ItemStats.objects.in_bulk()
        scales = set()
        for a, b in pairs:
            self.assertIsNotNone(rows[a].irt_scale_id)
            self.assertEqual(rows[a].irt_scale_id, rows[b].irt_scale_id)
            self.assertEqual((rows[b].response_count, rows[b].irt_response_count, rows[b].correct_rate),
                             (10, 10, Decimal("50.00")))
            scales.add(rows[a].irt_scale_id)
        self.assertEqual(len(scales), 4)

    def test_same_user_separate_attempts_stay_disconnected_until_linked(self):
        other = self.make_set("reading")
        exam = Exam.objects.create(source_set_id=other.pk, section="reading", display_order=2, title="Second")
        a, b = load_set(self.reading.pk, "reading")[:2]
        c, d = load_set(other.pk, "reading")[:2]
        ids = [q["source_item_id"] for q in (a, b, c, d)]
        self.answer_pair(self.exam, a, b)
        self.answer_pair(exam, c, d)
        rebuild_item_stats(timezone.now())
        first = ItemStats.objects.in_bulk(ids)
        self.assertEqual(len({row.irt_scale_id for row in first.values()}), 2)

        self.answer_pair(self.exam, b, c, times=2)
        rebuild_item_stats(timezone.now())
        linked = ItemStats.objects.in_bulk(ids)
        self.assertEqual(len({row.irt_scale_id for row in linked.values()}), 1)
        for pk in ids:
            self.assertIsNotNone(linked[pk].irt_scale_id)
            self.assertNotEqual(linked[pk].irt_scale_id, first[pk].irt_scale_id)
        self.assertEqual([linked[pk].irt_response_count for pk in ids], [10, 12, 12, 10])

        # A later calibration is a separate comparison even when no answers changed.
        rebuild_item_stats(timezone.now())
        new_ids = set(ItemStats.objects.filter(pk__in=ids).values_list("irt_scale_id", flat=True))
        self.assertEqual(len(new_ids), 1)
        self.assertNotIn(None, new_ids)
        self.assertNotIn(linked[ids[0]].irt_scale_id, new_ids)

    def test_demo_answers_remain_excluded_after_the_demo_ends(self):
        demo = get_user_model().objects.create_user(username="demo")
        access = DemoAccess.objects.create(user=demo, label="Preview")
        question = load_set(self.reading.pk, "reading")[0]
        for owner in ({"user": demo}, {"user": self.user}, {"user": None, "guest_id": uuid4()}):
            attempt = self.make_attempt(self.exam, timezone.now(), **owner)
            AttemptItem.objects.create(attempt=attempt, **question, selected_option=2, is_correct=True)
        self.assertEqual(rebuild_item_stats(timezone.now())["responses"], 2)
        access.expires_at = timezone.now()
        access.save()
        self.assertEqual(rebuild_item_stats(timezone.now())["responses"], 2)
        self.assertEqual(AttemptItem.objects.count(), 3)

    def test_rates_calibration_and_retry_across_versions(self):
        questions = load_set(self.reading.pk, "reading")
        with self.assertRaisesRegex(ValueError, "grading-time migration"):
            rebuild_item_stats(timezone.now() - timedelta(days=3650))
        former_exam = Exam.objects.create(source_set_id=uuid4(), title="Former set", section="reading", display_order=3)

        def answer(options, finalized, exam):
            attempt = self.make_attempt(exam, finalized)
            AttemptItem.objects.bulk_create([
                AttemptItem(attempt=attempt, **questions[i], selected_option=option,
                            is_correct=option == questions[i]["correct_answer"])
                for i, option in enumerate(options)
            ])

        for i in range(8):
            answer([2, 1, 1, None], timezone.now(), former_exam if i == 0 else self.exam)
        self.reading.items.filter(position=1).update(correct_answer=1, updated_at=timezone.now())
        questions = load_set(self.reading.pk, "reading")
        for _ in range(5):
            answer([2, 2, 1, None], timezone.now(), self.exam)
        cutoff = timezone.now()
        answer([1, 2, 2, 2], cutoff, self.exam)  # Exactly at the boundary belongs to the next run.
        summary = rebuild_item_stats(cutoff)
        self.assertEqual(summary["responses"], 39)
        self.assertEqual(summary["calibrated"], 2)
        ids = [q["source_item_id"] for q in questions[:4]]
        rows = ItemStats.objects.in_bulk(ids)
        self.assertEqual([(rows[k].correct_rate, rows[k].response_count) for k in ids],
                         [(Decimal("61.54"), 13), (Decimal("38.46"), 13), (Decimal("0"), 13), (None, 0)])
        calibrated_at = rows[ids[0]].irt_calibrated_at
        scale_id = rows[ids[0]].irt_scale_id
        self.assertIsNotNone(scale_id)
        self.assertEqual(rows[ids[1]].irt_scale_id, scale_id)
        self.assertIsNone(rows[ids[2]].irt_scale_id)
        self.assertIsNotNone(calibrated_at)
        self.assertEqual(rows[ids[0]].irt_response_count, 13)
        self.assertIsNone(rows[ids[0]].irt_discrimination)
        self.assertIsNone(rows[ids[0]].irt_guessing)
        self.assertEqual(rebuild_item_stats(cutoff.astimezone(dt_timezone(timedelta(hours=9)))), summary)
        retried = ItemStats.objects.get(pk=ids[0])
        self.assertEqual((retried.irt_calibrated_at, retried.irt_scale_id), (calibrated_at, scale_id))
        with self.assertRaisesRegex(ValueError, "newer cutoff"):
            rebuild_item_stats(cutoff - timedelta(microseconds=1))
        self.reading.items.filter(pk=ids[0]).update(correct_answer=2, updated_at=timezone.now())
        with patch("item_stats.batch.fit_rasch", return_value={}):
            rebuild_item_stats(timezone.now())
        row = ItemStats.objects.get(pk=ids[0])
        self.assertNotEqual(row.item_version, rows[ids[0]].item_version)
        self.assertEqual((row.irt_model, row.irt_difficulty, row.irt_response_count, row.irt_calibrated_at),
                         ("1PL", rows[ids[0]].irt_difficulty, 13, calibrated_at))
        self.assertEqual((row.response_count, row.correct_rate), (14, Decimal("64.29")))
        self.assertEqual(row.irt_scale_id, scale_id)

    def test_legacy_answers_count_by_id_without_modifying_snapshots(self):
        listening = load_set(self.listening.pk, "listening")[0]
        ibt_set = self.make_set("reading", "ibt")
        ibt_exam = Exam.objects.create(source_set_id=ibt_set.pk, exam_format="ibt", title="IBT",
                                       section="reading", display_order=1)
        reading = load_set(ibt_set.pk, "reading", "ibt")[0]

        def answer(exam, question, snapshot, *, attempt=None, **fields):
            values = {**question, "snapshot": snapshot, "is_correct": True, "selected_option": 2, **fields}
            return AttemptItem.objects.create(attempt=attempt or self.make_attempt(exam, timezone.now()), **values)

        legacy = {"audioUrl": "https://example.invalid/former.mp3"}
        answer(self.listen_exam, listening, legacy)
        answer(self.listen_exam, listening, {"_versionUnconfirmed": True}, is_correct=False)
        answer(self.listen_exam, listening, {"_confirmedStatsVersion": "old"}, is_correct=False)
        answer(self.listen_exam, listening, legacy, selected_option=None)
        answer(self.listen_exam, listening, legacy, is_correct=None)
        answer(self.listen_exam, listening, legacy, source_item_id=uuid4())
        pending = self.make_attempt(self.listen_exam, timezone.now(), status="in_progress",
                                    submitted_at=None, finalized_at=None)
        answer(self.listen_exam, listening, legacy, attempt=pending)
        answer(self.exam, listening, legacy)  # Wrong section.
        answer(self.exam, reading, {})  # Wrong exam format.
        order = {"answerMode": "sentence_order"}
        answer(ibt_exam, reading, order, selected_option=None, selected_order=["가", "나", "다", "라"])
        answer(ibt_exam, reading, order, selected_option=None, selected_order=["가", "나", None, "라"])

        snapshots = dict(AttemptItem.objects.values_list("pk", "snapshot"))
        self.assertEqual(rebuild_item_stats(timezone.now())["responses"], 4)
        for question, count, rate in ((listening, 3, Decimal("33.33")), (reading, 1, Decimal("100"))):
            row = ItemStats.objects.get(pk=question["source_item_id"])
            self.assertEqual((row.response_count, row.correct_rate, row.irt_difficulty), (count, rate, None))
        self.assertEqual(dict(AttemptItem.objects.values_list("pk", "snapshot")), snapshots)
