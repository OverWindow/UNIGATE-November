from unittest.mock import patch
from uuid import uuid4

from django.test import TransactionTestCase
from django.utils import timezone

from item_stats.batch import rebuild_item_stats
from item_stats.models import ItemStats
from pbt.bank import load_set
from pbt.models import Attempt, AttemptItem, Exam
from pbt.tests.test_core import BankFixtures
from question_bank.models import VisualAsset


class ConfirmedListeningTests(BankFixtures, TransactionTestCase):
    def setUp(self):
        super().setUp()
        self.listening.items.filter(position__in=(49, 50)).update(item_type="paired_listening")
        visual = self.listening.items.get(position=1)
        visual.item_type = "visual_scene"
        visual.save(update_fields=["item_type"])
        for option in range(1, 5):
            digest = str(option) * 64
            VisualAsset.objects.create(
                visual_asset_id=uuid4(), item=visual, content_hash=visual.content_hash, option_number=option,
                visual_role="choice", storage_url=f"https://example.invalid/{digest}.png", file_sha256=digest,
                mime_type="image/png", byte_size=1, is_current=True, created_at=timezone.now(), storage_backend="s3",
            )
        # A stable opaque audio URL is also used by historical presentations.
        audio = visual.audio_bindings.get().audio_asset
        audio.file_sha256 = "a" * 64
        audio.save(update_fields=["file_sha256"])
        self.questions = load_set(self.listening.pk, "listening")
        self.reading_approved = timezone.now()

    def attempt(self, exam=None, **overrides):
        exam = exam or self.listen_exam
        now = timezone.now()
        values = dict(exam=exam, exam_format=exam.exam_format, section=exam.section, user=self.user,
                      title=exam.title, mode="practice", status="submitted", started_at=now,
                      submitted_at=now, finalized_at=now)
        return Attempt.objects.create(**{**values, **overrides})

    def answer(self, attempt, question, option=2, **overrides):
        snapshot = {k: v for k, v in question["snapshot"].items() if not k.startswith("_")}
        values = dict(question, snapshot=snapshot, selected_option=option, answered_at=attempt.started_at,
                      is_correct=option == question["correct_answer"])
        return AttemptItem.objects.create(attempt=attempt, **{**values, **overrides})

    def rebuild(self, listening_approved, cutoff=None):
        with patch.multiple("item_stats.confirmed_responses", LISTENING_CONFIRMED_AT=listening_approved,
                            READING_CONFIRMED_AT=self.reading_approved):
            return rebuild_item_stats(cutoff or timezone.now())

    def test_all_50_positions_across_forms_and_calibration(self):
        second = self.make_set("listening")
        exam = Exam.objects.create(source_set_id=second.pk, section="listening", title="Second", display_order=2)
        for form, questions in ((self.listen_exam, self.questions), (exam, load_set(second.pk, "listening"))):
            attempt = self.attempt(form)
            for q in questions:
                self.answer(attempt, q)
        for index in range(12):
            attempt = self.attempt()
            self.answer(attempt, self.questions[48], option=1 if index < 6 else 2)
            follower = self.answer(attempt, self.questions[49], option=2 if index < 6 else 1)
        original = follower.snapshot.copy()
        approved = timezone.now()
        cutoff = timezone.now()
        summary = self.rebuild(approved, cutoff)
        self.assertEqual((summary["confirmed_listening_responses"], summary["responses"]), (124, 124))
        self.assertEqual(ItemStats.objects.filter(response_count__gt=0).count(), 100)
        stats = ItemStats.objects.get(pk=follower.source_item_id)
        self.assertEqual((stats.response_count, float(stats.correct_rate), stats.irt_response_count), (13, 53.85, 12))
        follower.refresh_from_db()
        self.assertEqual(follower.snapshot, {**original, "_confirmedStatsVersion": self.questions[49]["snapshot"]["_itemVersion"]})
        repeat = self.rebuild(approved, cutoff)
        self.assertEqual((repeat["confirmed_listening_responses"], repeat["responses"]), (0, 124))

    def test_grading_cutoff_and_listening_approval_are_independent_of_reading(self):
        self.answer(self.attempt(self.exam), load_set(self.reading.pk, "reading")[9])
        invalid = self.attempt()
        self.answer(invalid, self.questions[0], option=None)
        self.answer(invalid, self.questions[1], is_correct=None)
        self.answer(invalid, self.questions[2], correct_answer=1)
        self.answer(invalid, self.questions[3], source_item_id=uuid4())
        self.answer(invalid, self.questions[4], snapshot={"_itemVersion": "f" * 64, "_versionUnconfirmed": True})
        self.answer(self.attempt(status="in_progress", submitted_at=None, finalized_at=None), self.questions[0])
        self.answer(self.attempt(exam_format="ibt"), self.questions[0])
        boundary = self.attempt()
        approved = boundary.finalized_at
        self.answer(boundary, self.questions[9], snapshot={**self.questions[9]["snapshot"], "_versionUnconfirmed": True})
        self.answer(self.attempt(), self.questions[10])
        self.assertEqual(self.rebuild(approved, approved)["responses"], 0)
        summary = self.rebuild(approved)
        self.assertEqual((summary["confirmed_listening_responses"], summary["confirmed_reading_responses"],
                          summary["responses"]), (1, 0, 1))

    def test_media_changes_before_retry_exclude_only_the_affected_items_and_group(self):
        # Isolate a content-addressed file from the shared opaque audio fixture.
        binding = self.listening.items.get(position=2).audio_bindings.get()
        audio = binding.audio_asset
        audio.pk = uuid4()
        audio.storage_url = f"https://example.invalid/{audio.file_sha256}.mp3"
        audio.save(force_insert=True)
        binding.audio_asset = audio
        binding.save(update_fields=["audio_asset"])
        questions = load_set(self.listening.pk, "listening")
        old = self.answer(self.attempt(), questions[1])
        waiting = self.attempt()
        for pos in (1, 2, 3, 4, 49, 50):
            self.answer(waiting, questions[pos - 1])
        approved = timezone.now()
        self.assertEqual(self.rebuild(approved, waiting.finalized_at)["responses"], 1)

        audio.file_sha256 = "b" * 64
        audio.save(update_fields=["file_sha256"])
        self.listening.items.get(position=1).visual_assets.filter(option_number=2).update(file_sha256="c" * 64)
        current = self.listening.items.get(position=3).audio_bindings
        new_binding = current.get(is_current=True)
        current.update(is_current=False)
        new_binding.pk, new_binding.created_at = uuid4(), timezone.now()
        new_binding.save(force_insert=True)
        leader = self.listening.items.get(position=49).audio_bindings.get()
        replacement = leader.audio_asset
        replacement.pk, replacement.created_at = uuid4(), timezone.now()
        replacement.save(force_insert=True)
        leader.audio_asset = replacement
        leader.save(update_fields=["audio_asset"])

        summary = self.rebuild(approved)
        self.assertEqual((summary["confirmed_listening_responses"], summary["responses"]), (1, 1))
        self.assertEqual(list(waiting.items.filter(snapshot__has_key="_confirmedStatsVersion")
                              .values_list("position", flat=True)), [4])
        old.refresh_from_db()
        self.assertIn("_confirmedStatsVersion", old.snapshot)

    def test_changed_opaque_media_urls_require_unambiguous_file_history(self):
        item = self.listening.items.get(position=1)
        origin = "https://example.invalid"
        current_image = item.visual_assets.filter(is_current=True, option_number=2)
        current_image.update(storage_url=f"{origin}/current-chart.png")
        for name, audio_hash, image_hash in (("old", "a", "2"), ("reused", "a", "2"), ("reused", "f", "f")):
            binding = item.audio_bindings.get(is_current=True)
            audio = binding.audio_asset
            audio.pk, audio.storage_url, audio.file_sha256 = uuid4(), f"{origin}/{name}.mp3", audio_hash * 64
            audio.save(force_insert=True)
            binding.pk, binding.audio_asset, binding.is_current = uuid4(), audio, False
            binding.save(force_insert=True)
            image = current_image.get()
            image.pk, image.storage_url, image.file_sha256 = uuid4(), f"{origin}/{name}.png", image_hash * 64
            image.is_current = False
            image.save(force_insert=True)

        question = load_set(self.listening.pk, "listening")[0]
        snapshot = {k: v for k, v in question["snapshot"].items() if not k.startswith("_")}
        answers = []
        for audio_name, image_name in (("old", "old"), ("reused", "old"), ("old", "reused")):
            shown = {**snapshot, "audioUrl": f"{origin}/{audio_name}.mp3",
                     "visuals": {**snapshot["visuals"], "2": f"{origin}/{image_name}.png"}}
            answers.append(self.answer(self.attempt(), question, snapshot=shown))
        summary = self.rebuild(timezone.now())
        self.assertEqual((summary["confirmed_listening_responses"], summary["responses"]), (1, 1))
        bound = AttemptItem.objects.filter(snapshot__has_key="_confirmedStatsVersion")
        self.assertEqual(list(bound.values_list("pk", flat=True)), [answers[0].pk])

    def test_follower_uses_the_recorded_group_leader_audio_even_when_leader_was_unanswered(self):
        expected = set()
        for leader_option in (2, None):
            attempt = self.attempt()
            for question in self.questions:
                position = question["position"]
                selected = {4: 2, 49: leader_option, 50: 2}.get(position)
                row = self.answer(attempt, question, option=selected)
                if position == 49:
                    row.snapshot["audioUrl"] = f"https://example.invalid/{'f' * 64}.mp3"
                    row.save(update_fields=["snapshot"])
                if position == 4:
                    expected.add(row.pk)
        # Sparse legacy attempts can contain only the follower the learner answered.
        sparse = self.answer(self.attempt(), self.questions[49])
        sparse.snapshot["_answerOnly"] = True
        sparse.save(update_fields=["snapshot"])
        expected.add(sparse.pk)

        summary = self.rebuild(timezone.now())
        bound = AttemptItem.objects.filter(snapshot__has_key="_confirmedStatsVersion")
        self.assertEqual(set(bound.values_list("pk", flat=True)), expected)
        self.assertEqual((summary["confirmed_listening_responses"], summary["responses"]), (3, 3))
