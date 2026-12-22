from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth.models import Permission
from django.db import connection, DatabaseError
from django.test import Client, TransactionTestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone

from item_stats.models import ItemStats
from question_bank.models import AudioAsset, Item, ItemAudioBinding
from ..bank import BankNotReady, load_question
from ..models import Attempt, Exam
from .test_core import BankFixtures


class AnswerStorageTests(BankFixtures, TransactionTestCase):
    def setUp(self):
        super().setUp()
        self.exams = [self.exam, self.listen_exam]
        for section in ("reading", "listening"):
            source = self.make_set(section, "ibt")
            self.exams.append(Exam.objects.create(source_set_id=source.pk, exam_format="ibt",
                title="Synthetic IBT", section=section, display_order=1, guest_slot=1, is_published=True))

    def start(self, exam, client=None, mode="practice"):
        client = client or self.client
        response = client.post(f"/api/{exam.exam_format}/attempts/",
            {"examId": str(exam.pk), "mode": mode}, content_type="application/json")
        self.assertEqual(response.status_code, 201)
        self.enter_timed(response.json(), client)
        attempt = Attempt.objects.get(pk=response.json()["id"])
        return attempt, f"/api/{exam.exam_format}/attempts/{attempt.pk}/"

    def answer(self, client, path, position, option):
        response = client.put(path + f"answers/{position}/", {"selectedOption": option},
                              content_type="application/json")
        self.assertEqual(response.status_code, 200)

    def test_version_conflict_before_first_save_and_stats_in_authorized_review(self):
        attempt, path = self.start(self.exam)
        original = self.client.get(path).json()["items"][0]
        self.assertRegex(original["version"], "^[0-9a-f]{64}$")
        self.assertNotIn("_itemVersion", original)
        self.assertNotIn("stats", original)
        self.reading.items.filter(position=1).update(correct_answer=1)
        answer_url = path + "answers/1/"
        stale = self.client.put(answer_url, {"selectedOption": 2, "version": original["version"]},
                                content_type="application/json")
        self.assertEqual((stale.status_code, stale.json()["error"]), (409, "question_changed"))
        self.assertFalse(attempt.items.exists())
        current = self.client.get(path).json()["items"][0]
        self.assertNotEqual(current["version"], original["version"])
        self.assertEqual(self.client.put(answer_url, {"selectedOption": 1, "version": current["version"]},
                                         content_type="application/json").status_code, 200)
        saved = attempt.items.get(position=1)
        self.assertNotEqual(saved.snapshot["_itemVersion"], current["version"])
        scale_id = uuid4()
        ItemStats.objects.create(item_id=saved.source_item_id, item_version="previous",
                                 correct_rate=75, response_count=4, stats_as_of=timezone.now(),
                                 irt_model="1PL", irt_difficulty=0.5, irt_scale_id=scale_id)
        self.client.post(path + "submit/")
        with CaptureQueriesContext(connection) as queries:
            reviewed = self.client.get(path + "result/").json()["items"]
        self.assertEqual(sum('FROM "item_stats"' in row["sql"] for row in queries), 1)
        self.assertEqual(reviewed[0]["stats"]["correctRate"], 75)
        self.assertNotIn("irtScaleId", reviewed[0]["stats"])
        self.assertIsNone(reviewed[1]["stats"])
        self.reading.items.filter(position=1).update(correct_answer=3)
        revised = self.client.get(path + "result/").json()["items"][0]
        self.assertEqual(revised["stats"], reviewed[0]["stats"])
        self.assertEqual((revised["correctAnswer"], revised["isCorrect"]), (1, True))

        self.user.is_staff = True
        self.user.save(update_fields=["is_staff"])
        self.user.user_permissions.add(Permission.objects.get(codename="view_itemstats"))
        report = self.client.get(reverse("admin:item_stats_itemstats_changelist"), {"exam": self.exam.pk})
        self.assertEqual(report.context["rows"][0]["stats"], {**revised["stats"], "irtScaleId": str(scale_id)})

        replacement = uuid4()
        self.reading.items.filter(position=1).update(item_id=replacement)
        ItemStats.objects.create(item_id=replacement, item_version="replacement", response_count=19,
                                 stats_as_of=timezone.now())
        self.assertEqual(self.client.get(path + "result/").json()["items"][0]["stats"], reviewed[0]["stats"])
        self.assertEqual(Client().get(path + "result/").status_code, 401)
        self.assertEqual(self.member_client(plus=False).get(path + "result/").status_code, 404)

    def test_same_url_audio_replacement_and_unverified_clients(self):
        attempt, path = self.start(self.listen_exam)
        original = self.client.get(path).json()["items"][0]
        audio = AudioAsset.objects.get(item_bindings__item__set=self.listening, item_bindings__item__position=1)
        AudioAsset.objects.filter(pk=audio.pk).update(file_sha256="f" * 64)
        current = self.client.get(path).json()["items"][0]
        self.assertEqual(current["audioUrl"], original["audioUrl"])
        self.assertNotEqual(current["version"], original["version"])
        self.answer(self.client, path, 1, 2)
        saved = attempt.items.get(position=1)
        self.assertTrue(saved.snapshot["_versionUnconfirmed"])
        ItemStats.objects.create(item_id=saved.source_item_id, item_version="previous", response_count=8,
                                 stats_as_of=timezone.now())
        self.client.post(path + "submit/")
        self.assertEqual(self.client.get(path + "result/").json()["items"][0]["stats"]["responseCount"], 8)

        # Legacy listening snapshots have no recorded item version.
        saved.snapshot = {k: v for k, v in saved.snapshot.items() if not k.startswith("_")}
        saved.save(update_fields=["snapshot"])
        self.assertEqual(self.client.get(path + "result/").json()["items"][0]["stats"]["responseCount"], 8)

    def test_changed_shared_material_rejects_old_pair_token_and_shows_stats_on_review(self):
        for exam, first in ((self.exam, 49), (self.exams[2], 23)):
            with self.subTest(format=exam.exam_format):
                if exam.exam_format == "pbt":
                    Item.objects.filter(set_id=exam.source_set_id, position__in=(first, first + 1)).update(item_type="paired_reading")
                attempt, path = self.start(exam)
                original = self.client.get(path).json()["items"]
                self.assertEqual(self.client.put(path + f"answers/{first}/",
                    {"selectedOption": 2, "version": original[first - 1]["version"]}, content_type="application/json").status_code, 200)
                leader = Item.objects.get(set_id=exam.source_set_id, position=first)
                leader.content_json["auxiliary_text"] = "New shared context"
                leader.save(update_fields=["content_json"])
                url = path + f"answers/{first + 1}/"
                stale = self.client.put(url, {"selectedOption": 2, "version": original[first]["version"]},
                                        content_type="application/json")
                self.assertEqual((stale.status_code, stale.json()["error"]), (409, "question_changed"))
                resumed = self.client.get(path).json()["items"]
                self.assertNotEqual(resumed[first - 1]["auxiliary"], "New shared context")
                self.assertIsNone(resumed[first]["version"])
                self.assertEqual(self.client.put(url, {"selectedOption": 2, "version": None},
                                                 content_type="application/json").status_code, 200)
                follower = attempt.items.get(position=first + 1)
                self.assertTrue(follower.snapshot["_versionUnconfirmed"])
                ItemStats.objects.create(item_id=follower.source_item_id, item_version="previous", response_count=7,
                                         stats_as_of=timezone.now())
                self.client.post(path + "submit/")
                self.assertEqual(self.client.get(path + "result/").json()["items"][first]["stats"]["responseCount"], 7)

    def test_replaced_group_leader_audio_changes_follower_version_at_same_url(self):
        for exam, first in ((self.listen_exam, 49), (self.exams[3], 15)):
            with self.subTest(format=exam.exam_format):
                if exam.exam_format == "pbt":
                    Item.objects.filter(set_id=exam.source_set_id, position__in=(first, first + 1)).update(item_type="paired_listening")
                def follower():
                    return load_question(exam.source_set_id, "listening", exam.exam_format, first + 1)["snapshot"]
                before = follower()
                binding = ItemAudioBinding.objects.select_related("audio_asset").get(item__set_id=exam.source_set_id, item__position=first)
                replacement = binding.audio_asset
                replacement.pk = uuid4()
                replacement.file_sha256 = "f" * 64
                replacement.save(force_insert=True)
                binding.audio_asset = replacement
                binding.save(update_fields=["audio_asset"])
                after = follower()
                self.assertEqual(after["audioUrl"], before["audioUrl"])
                self.assertEqual(after["_memberVersion"], before["_memberVersion"])
                self.assertNotEqual(after["_itemVersion"], before["_itemVersion"])

    def test_timeout_records_actual_grading_time_once(self):
        attempt, path = self.start(self.exam, mode="timed")
        deadline = timezone.now() - timedelta(minutes=10)
        Attempt.objects.filter(pk=attempt.pk).update(expires_at=deadline)
        before_grading = timezone.now()
        self.assertEqual(self.client.post(path + "submit/").status_code, 200)
        attempt.refresh_from_db()
        self.assertEqual(attempt.submitted_at, deadline)
        self.assertGreaterEqual(attempt.finalized_at, before_grading)
        finalized_at = attempt.finalized_at
        self.client.post(path + "submit/")
        attempt.refresh_from_db()
        self.assertEqual(attempt.finalized_at, finalized_at)

    def test_pbt_loads_one_bank_item_per_new_answer_and_only_reads_the_current_answer(self):
        attempt, path = self.start(self.exam)
        with patch.object(Item, "from_db", wraps=Item.from_db) as bank_items:
            with CaptureQueriesContext(connection) as first:
                self.answer(self.client, path, 1, 2)
            for position in range(2, 51):
                self.answer(self.client, path, position, 2)
            self.assertEqual(bank_items.call_count, 50)

            with CaptureQueriesContext(connection) as edit:
                self.answer(self.client, path, 1, 3)
            self.assertEqual(bank_items.call_count, 50)

        for captured in (first, edit):
            reads = [row["sql"] for row in captured if 'FROM "pbt_attempt_items"' in row["sql"]]
            self.assertEqual(len(reads), 1)
            self.assertIn('"pbt_attempt_items"."position" = 1', reads[0].partition(" WHERE ")[2])
        self.assertFalse(any('"topik_bank".' in row["sql"] for row in edit))
        self.assertFalse(any('UPDATE "pbt_attempts"' in row["sql"] for row in edit))
        attempt.refresh_from_db()
        self.assertEqual(attempt.answered_count, 50)

    def test_new_answers_require_a_published_set_and_complete_numbering(self):
        attempt, path = self.start(self.exam)
        self.reading.review_status = "draft"
        self.reading.save(update_fields=["review_status"])
        url = path + "answers/1/"
        response = self.client.put(url, {"selectedOption": 2}, content_type="application/json")
        self.assertEqual((response.status_code, response.json()["error"]), (409, "exam_not_ready"))

        self.reading.review_status = "reviewed"
        self.reading.save(update_fields=["review_status"])
        self.reading.items.filter(position=50).update(position=None)
        response = self.client.put(url, {"selectedOption": 2}, content_type="application/json")
        self.assertEqual((response.status_code, response.json()["error"]), (409, "exam_not_ready"))
        self.assertFalse(attempt.items.exists())
        attempt.refresh_from_db()
        self.assertEqual(attempt.answered_count, 0)

    def test_only_answers_are_stored_and_all_questions_are_returned(self):
        for exam in self.exams:
            count = 50 if exam.exam_format == "pbt" else 30
            for plus in (False, True):
                client = self.member_client(plus)
                for mode in ("practice", "timed"):
                    with self.subTest(format=exam.exam_format, section=exam.section, plus=plus, mode=mode):
                        attempt, path = self.start(exam, client, mode)
                        self.assertFalse(attempt.items.exists())
                        detail = client.get(path).json()
                        self.assertEqual(len(detail["items"]), count)
                        self.assertTrue(all(q["selectedOption"] is None for q in detail["items"]))
                        self.assertFalse(attempt.items.exists())
                        self.answer(client, path, 1, None)
                        self.assertFalse(attempt.items.exists())
                        self.answer(client, path, 1, 2)
                        first_id = attempt.items.get(position=1).pk
                        self.answer(client, path, 1, 1)
                        self.assertEqual(attempt.items.get(position=1).pk, first_id)
                        self.answer(client, path, count, 2)
                        self.assertEqual(attempt.items.count(), 2)
                        self.answer(client, path, 1, None)
                        self.answer(client, path, 1, None)
                        self.assertEqual(attempt.items.count(), 1)
                        restored = client.get(path).json()
                        self.assertEqual(restored["answeredCount"], 1)
                        self.assertEqual([q["position"] for q in restored["items"]], list(range(1, count + 1)))
                        self.assertIsNone(restored["items"][0]["selectedOption"])
                        self.assertEqual(restored["items"][-1]["selectedOption"], 2)
                        for question in restored["items"]:
                            self.assertNotIn("_answerOnly", question)
                            self.assertNotIn("correctAnswer", question)
                        submitted = client.post(path + "submit/").json()
                        self.assertEqual(submitted["answeredCount"], 1)
                        self.assertEqual(attempt.items.count(), 1)
                        result = client.get(path + "result/")
                        self.assertEqual(submitted["score"], 2 if count == 50 else 3)
                        questions = result.json()["items"]
                        self.assertEqual(len(questions), count)
                        self.assertFalse(questions[0]["isCorrect"])
                        self.assertTrue(questions[-1]["isCorrect"])
                        self.assertNotIn("_answerOnly", questions[-1])
                        self.assertEqual(attempt.items.count(), 1)

    def test_empty_submission_does_not_create_items(self):
        self.client.force_login(self.user)
        for exam in self.exams:
            attempt, path = self.start(exam)
            for _ in range(2):
                submitted = self.client.post(path + "submit/").json()
                self.assertEqual((submitted["score"], submitted["answeredCount"]), (0, 0))
            result = self.client.get(path + "result/").json()
            self.assertEqual(len(result["items"]), 50 if exam.exam_format == "pbt" else 30)
            self.assertTrue(all(q["isCorrect"] is False for q in result["items"]))
            self.assertFalse(attempt.items.exists())

    def test_saved_content_is_frozen_and_cleared_content_comes_from_bank(self):
        self.client.force_login(self.user)
        for exam in (self.exam, self.exams[2]):
            attempt, path = self.start(exam)
            self.answer(self.client, path, 1, 2)
            original = attempt.items.get(position=1)
            Item.objects.filter(set_id=exam.source_set_id, position__in=[1, 2]).update(
                content_json={"question_prompt": "Updated prompt"}, correct_answer=3, explanation="Updated explanation")
            questions = self.client.get(path).json()["items"]
            self.assertEqual(questions[0]["prompt"], original.snapshot["prompt"])
            self.assertEqual(questions[1]["prompt"], "Updated prompt")
            self.answer(self.client, path, 1, None)
            self.assertFalse(attempt.items.exists())
            self.assertEqual(self.client.get(path).json()["items"][0]["prompt"], "Updated prompt")
            self.answer(self.client, path, 1, 3)
            saved = attempt.items.get(position=1)
            self.assertEqual((saved.correct_answer, saved.explanation), (3, "Updated explanation"))
            self.assertNotEqual(saved.pk, original.pk)

    def test_legacy_snapshots_survive_reads_clears_and_bank_unavailability(self):
        self.client.force_login(self.user)
        for exam in self.exams:
            attempt, path = self.start(exam)
            self.store_legacy_items(attempt)
            original = list(attempt.items.values())
            with patch("pbt.services.load_set", side_effect=BankNotReady), \
                    patch("pbt.views.load_question", side_effect=BankNotReady):
                self.assertEqual(self.client.get(path).status_code, 200)
                self.assertEqual(list(attempt.items.values()), original)
                self.answer(self.client, path, 1, 2)
                self.answer(self.client, path, 1, None)
                self.assertEqual(list(attempt.items.values_list("pk", flat=True)), [row["id"] for row in original])
                cleared = attempt.items.get(position=1)
                self.assertIsNone(cleared.selected_option)
                self.assertEqual(cleared.snapshot, original[0]["snapshot"])
                self.answer(self.client, path, 2, 2)
                self.assertEqual(self.client.post(path + "submit/").status_code, 200)
                final_items = list(attempt.items.values())
                final_attempt = Attempt.objects.values().get(pk=attempt.pk)
                for _ in range(2):
                    self.assertEqual(self.client.get(path + "result/").status_code, 200)
                    self.assertEqual(self.client.post(path + "submit/").status_code, 200)
                self.assertEqual(list(attempt.items.values()), final_items)
                self.assertEqual(Attempt.objects.values().get(pk=attempt.pk), final_attempt)

    def test_missing_bank_returns_controlled_error_but_saved_answers_can_be_submitted(self):
        self.client.force_login(self.user)
        for exam in (self.exam, self.exams[2]):
            attempt, path = self.start(exam)
            self.answer(self.client, path, 1, 2)
            with patch("pbt.services.load_set", side_effect=BankNotReady), \
                    patch("pbt.views.load_question", side_effect=BankNotReady):
                detail = self.client.get(path)
                self.assertEqual((detail.status_code, detail.json()["error"]), (409, "exam_not_ready"))
                missing = self.client.put(path + "answers/2/", {"selectedOption": 2}, content_type="application/json")
                self.assertEqual(missing.status_code, 409)
                self.answer(self.client, path, 1, 2)
                submitted = self.client.post(path + "submit/")
                self.assertEqual(submitted.status_code, 200)
                self.assertEqual(submitted.json()["score"], 2 if exam.exam_format == "pbt" else 3)
                self.assertEqual(attempt.items.count(), 1)

    def test_failed_clear_rolls_back_item_deletion_and_count(self):
        attempt, path = self.start(self.exam)
        self.answer(self.client, path, 1, 2)
        before = list(attempt.items.values())
        with patch("pbt.views.Attempt.save", side_effect=DatabaseError("synthetic")):
            response = self.client.put(path + "answers/1/", {"selectedOption": None}, content_type="application/json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(list(attempt.items.values()), before)
        attempt.refresh_from_db()
        self.assertEqual(attempt.answered_count, 1)

    def test_positions_outside_exam_are_rejected_without_saving(self):
        for exam in self.exams:
            attempt, path = self.start(exam)
            count = 50 if exam.exam_format == "pbt" else 30
            for position in (0, count + 1, 100):
                response = self.client.put(path + f"answers/{position}/", {"selectedOption": 2},
                                           content_type="application/json")
                self.assertEqual(response.status_code, 404)
            self.assertFalse(attempt.items.exists())
