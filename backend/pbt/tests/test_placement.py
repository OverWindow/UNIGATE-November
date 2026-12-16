import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch

from django.db import DatabaseError, connections
from django.test import Client, TransactionTestCase, override_settings
from django.utils import timezone

from accounts.models import DemoAccess
from item_stats import listening_scale, reading_scale
from item_stats.reading import estimate, level
from question_bank.models import Item, ItemAudioBinding, VisualAsset
from .. import bank
from ..ability import PLACEMENT
from ..bank import BankNotReady, load_placement_questions, load_set
from ..models import Attempt, Ability, AbilityResponse
from .test_core import BankFixtures


START = "/api/level-test/start/"
ANSWERS = "/api/level-test/answers/"
ME = "/api/me/reading-ability/"


def post(client, path, data=None):
    return client.post(path, data or {}, content_type="application/json")


class PlacementFixtures(BankFixtures):
    def setUp(self):
        super().setUp()
        # Bind the released coefficients to synthetic questions for this test only.
        for source, calibration in ((self.reading, reading_scale), (self.listening, listening_scale)):
            scale = {}
            for q in load_set(source.pk, source.section):
                position = q["position"]
                if position in calibration.ITEMS:
                    fingerprint = reading_scale.fingerprint(q["source_item_id"], q["snapshot"]["_itemVersion"])
                    scale[position] = (fingerprint, calibration.ITEMS[position][1])
            self.enterContext(patch.object(calibration, "ITEMS", scale))

    def place(self, path="10", client=None):
        client = client or self.client
        state = post(client, START).json()
        for index, bit in enumerate(path, 1):
            question = state["question"]
            self.assertEqual(question["position"], index)
            self.assertFalse({"correctAnswer", "explanation", "isCorrect", "difficulty", "_itemVersion"} & question.keys())
            state = post(client, ANSWERS, {"version": question["version"], "selectedOption": int(bit) + 1}).json()
        self.assertNotIn("question", state)
        self.assertEqual(state, client.get(ME).json())
        return state

    def exam_answers(self, answers, mode="practice", exam=None):
        data = post(self.client, "/api/pbt/attempts/", {"examId": str((exam or self.exam).pk), "mode": mode}).json()
        self.enter_timed(data, self.client)
        path = f"/api/pbt/attempts/{data['id']}/"
        questions = self.client.get(path).json()["items"]
        for pos, option in answers:
            body = {"selectedOption": option, "version": questions[pos - 1]["version"]}
            result = self.client.put(path + f"answers/{pos}/", body, content_type="application/json")
            self.assertEqual(result.status_code, 200)
        return path


@override_settings(TOPIQ_GA4_API_SECRET="")
class PlacementTests(PlacementFixtures, TransactionTestCase):
    def test_placement_builds_only_candidates_with_identical_versions(self):
        for source, queries in ((self.reading, 3), (self.listening, 4)):
            with self.subTest(section=source.section):
                wanted = PLACEMENT[source.section]
                expected = {q["position"]: q for q in load_set(source.pk, source.section) if q["position"] in wanted}
                with patch.object(bank, "_digest", wraps=bank._digest) as digest, self.assertNumQueries(queries):
                    questions = load_placement_questions(source.pk, source.section, wanted)
                self.assertEqual(digest.call_count, len(wanted))
                self.assertEqual(questions, expected)

    def test_placement_still_checks_other_items_and_media(self):
        other = self.reading.items.filter(position=50)
        other.update(choices=[], content_json={"choices": ["a", "b", "c", "d"]})
        load_placement_questions(self.reading.pk, "reading", PLACEMENT["reading"])
        other.update(content_json={})
        with self.assertRaisesRegex(BankNotReady, "invalid_choices"):
            load_placement_questions(self.reading.pk, "reading", PLACEMENT["reading"])
        other.update(choices=["a", "b", "c", "d"])
        VisualAsset.objects.filter(item__set=self.reading, item__position=10).update(is_current=False)
        with self.assertRaisesRegex(BankNotReady, "missing_material_image"):
            load_placement_questions(self.reading.pk, "reading", PLACEMENT["reading"])
        ItemAudioBinding.objects.filter(item__set=self.listening, item__position=50).update(is_current=False)
        with self.assertRaisesRegex(BankNotReady, "missing_audio"):
            load_placement_questions(self.listening.pk, "listening", PLACEMENT["listening"])

    def test_placement_requires_published_complete_layout_and_standalone_candidates(self):
        wanted = PLACEMENT["reading"]
        self.reading.items.filter(position=wanted[0]).update(item_type="paired_test")
        with self.assertRaisesRegex(BankNotReady, "invalid_question_group"):
            load_placement_questions(self.reading.pk, "reading", wanted)
        self.reading.items.filter(position=50).update(position=None)
        with self.assertRaisesRegex(BankNotReady, "requires_50_questions"):
            load_placement_questions(self.reading.pk, "reading", wanted)
        self.reading.review_status = "draft"
        self.reading.save(update_fields=["review_status"])
        with self.assertRaisesRegex(BankNotReady, "set_unavailable"):
            load_placement_questions(self.reading.pk, "reading", wanted)

    def test_placement_paths_and_account_isolation(self):
        self.assertEqual(self.client.get(ME).json()["status"], "not_started")
        for path, expected, group in [
            ("000", 30, "basic"), ("001", 42, "standard"), ("10", 48, "standard"),
            ("01", 48, "standard"), ("110", 54, "standard"), ("111", 67, "challenge"),
        ]:
            with self.subTest(path=path):
                client = self.member_client(False)
                data = self.place(path, client)
                self.assertEqual((data["level"], data["band"]), (expected, group))
                self.assertEqual(data["answeredCount"], len(path))
                self.assertEqual(data["recommendedExamId"], str(self.exam.pk))
                self.assertEqual(post(client, START).json(), data)
        self.assertEqual(self.client.get(ME).json()["status"], "not_started")
        self.assertEqual(AbilityResponse.objects.count(), 16)

    def test_login_demo_csrf_and_input_validation(self):
        guest = Client()
        self.assertEqual(guest.get(ME).status_code, 401)
        self.assertEqual(post(guest, START, {"claim": True}).status_code, 401)
        self.assertEqual(post(guest, ANSWERS).status_code, 400)
        csrf = Client(enforce_csrf_checks=True)
        csrf.force_login(self.user)
        self.assertEqual(post(csrf, START).json(), {"error": "csrf_failed"})
        answer = {"version": "a" * 64, "selectedOption": 1}
        self.assertEqual(post(self.client, ANSWERS, answer).status_code, 409)
        for invalid in ({"selectedOption": True}, {"selectedOption": 0}, {"selectedOption": 5},
                        {"version": None}, {"isCorrect": True}, {"level": 80}):
            self.assertEqual(post(self.client, ANSWERS, answer | invalid).status_code, 400)
        DemoAccess.objects.create(user=self.user, label="synthetic")
        self.assertEqual(self.client.get(ME).status_code, 403)
        self.assertEqual(post(self.client, START).status_code, 403)
        self.assertFalse(Ability.objects.exists())

    def test_resume_stale_revision_and_retry(self):
        first = post(self.client, START)
        self.assertIn("no-store", first.headers["Cache-Control"])
        answer = {"version": first.json()["question"]["version"], "selectedOption": 2}
        other = self.member_client(False)
        post(other, START)
        self.assertEqual(post(other, ANSWERS, answer).status_code, 409)
        second = post(self.client, ANSWERS, answer).json()
        self.assertEqual(post(self.client, START).json(), second)
        self.assertNotIn("question", self.client.get(ME).json())
        self.assertEqual(post(self.client, ANSWERS, answer).json(), second)
        self.assertEqual(post(self.client, ANSWERS, answer | {"selectedOption": 1}).status_code, 409)
        Item.objects.filter(set=self.reading, position=32).update(correct_answer=1)
        self.assertEqual(post(self.client, ANSWERS, {"version": second["question"]["version"],
                                                  "selectedOption": 2}).status_code, 503)
        self.assertEqual(post(self.client, START).status_code, 503)
        self.assertEqual(AbilityResponse.objects.count(), 1)

    def test_submission_deduplicates_and_preserves_old_results(self):
        initial = self.place()
        path = self.exam_answers([(1, 1), (1, 2), (7, 1), (32, 2), (26, 2), (10, 1), (8, None)])
        self.client.put(path + "answers/9/", {"selectedOption": 2}, content_type="application/json")
        self.assertEqual(self.client.get(ME).json(), initial)
        for _ in range(2):
            self.assertEqual(self.client.post(path + "submit/").status_code, 200)
        result = self.client.get(path + "result/").json()
        change = result["readingAbilityChange"]
        self.assertEqual(change["addedCount"], 2)
        self.assertEqual(change["before"], 48)
        self.assertEqual(change["after"], self.client.get(ME).json()["level"])
        self.assertEqual(result["score"], 8)
        self.assertEqual(list(AbilityResponse.objects.order_by("pk").values_list("position", flat=True)), [7, 32, 1, 26])
        retry = self.exam_answers([(1, 1), (26, 1)])
        self.client.post(retry + "submit/")
        self.assertNotIn("readingAbilityChange", self.client.get(retry + "result/").json())
        later = self.exam_answers([(6, 1)], "timed")
        Attempt.objects.filter(status="in_progress").update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.client.get("/api/pbt/exams/").status_code, 200)
        update = self.client.get(later + "result/").json()["readingAbilityChange"]
        self.assertEqual(update["before"], change["after"])
        self.assertLess(update["after"], update["before"])
        self.assertEqual(self.client.get(path + "result/").json()["readingAbilityChange"], change)
        profile = Ability.objects.get()
        self.assertEqual(level(profile.initial_theta), 48)
        self.assertEqual(profile.answered_count, 5)
        self.assertEqual(self.member_client(False).get(path + "result/").status_code, 404)

    def test_prior_first_confirmed_responses_and_rolling_estimate(self):
        first = self.exam_answers([(7, 2), (32, 1)])
        self.client.post(first + "submit/")
        # The first evidence is older than every recent history page.
        now = timezone.now()
        Attempt.objects.bulk_create([
            Attempt(exam=self.listen_exam, user=self.user, title=self.listen_exam.title, section="listening",
                    mode="practice", status="submitted", started_at=now, submitted_at=now, finalized_at=now)
            for _ in range(100)
        ])
        again = self.exam_answers([(7, 1), (32, 1)])
        self.client.post(again + "submit/")
        self.assertFalse(Ability.objects.exists())
        self.assertEqual(post(self.client, START).json()["level"], 48)
        self.assertNotIn("readingAbilityChange", self.client.get(first + "result/").json())
        path = self.exam_answers([(pos, 2) for pos in range(11, 32)])
        self.client.post(path + "submit/")
        profile = Ability.objects.get()
        self.assertEqual(profile.answered_count, 23)
        expected, sd = estimate((reading_scale.ITEMS[p][1], True) for p in range(12, 32))
        self.assertAlmostEqual(profile.theta, expected)
        self.assertAlmostEqual(profile.posterior_sd, sd)

    def test_submission_during_placement_and_exclusions(self):
        first = post(self.client, START).json()["question"]
        post(self.client, ANSWERS, {"version": first["version"], "selectedOption": 2})
        path = self.exam_answers([(7, 1), (32, 2)])
        self.client.post(path + "submit/")
        pending = post(self.client, START).json()
        self.assertEqual(pending["question"]["position"], 3)
        final = post(self.client, ANSWERS, {"version": pending["question"]["version"], "selectedOption": 1})
        self.assertEqual(final.json()["level"], 54)
        self.assertEqual(final.json()["answeredCount"], 3)
        Item.objects.filter(set=self.reading, position=8).update(correct_answer=1)
        uncalibrated = self.exam_answers([(8, 1), (10, 1)])
        self.client.post(uncalibrated + "submit/")
        self.assertEqual(self.client.get(ME).json(), final.json())
        self.assertNotIn("readingAbilityChange", self.client.get(uncalibrated + "result/").json())

    @override_settings(TOPIQ_GA4_API_SECRET="synthetic", TOPIQ_GA4_DEBUG=False)
    @patch("accounts.analytics.send_event")
    def test_analytics_only_after_commit_and_once_per_transition(self, send):
        self.client.cookies["_ga"] = "GA1.1.123.456"
        with patch.object(Ability, "save", side_effect=DatabaseError("synthetic")):
            self.assertEqual(post(self.client, START).status_code, 503)
        send.assert_not_called()
        state = post(self.client, START).json()
        for option in (2, 1):
            data = {"version": state["question"]["version"], "selectedOption": option}
            state = post(self.client, ANSWERS, data).json()
            self.assertEqual(state, post(self.client, ANSWERS, data).json())
        self.assertEqual(state, post(self.client, START).json())
        path = self.exam_answers([(8, 2)])
        for _ in range(2):
            self.client.post(path + "submit/")
            self.client.get(path + "result/")
        events = [json.loads(call.args[1])["events"][0] for call in send.call_args_list]
        self.assertEqual(events, [
            {"name": "level_start", "params": {"level_name": "reading_placement"}},
            {"name": "level_end", "params": {"level_name": "reading_placement", "success": 1}},
            {"name": "reading_ability_update", "params": {}},
        ])

    def test_concurrent_answers_cannot_advance_twice(self):
        first = post(self.client, START).json()
        clients = [Client(), Client()]
        for client in clients:
            client.cookies.update(self.client.cookies)
        barrier = Barrier(2)

        def answer(client):
            try:
                barrier.wait(timeout=10)
                return post(client, ANSWERS, {"version": first["question"]["version"], "selectedOption": 2}).json()
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            result = list(executor.map(answer, clients))
        self.assertEqual(result[0], result[1])
        self.assertEqual(result[0]["question"]["position"], 2)
        self.assertEqual(AbilityResponse.objects.count(), 1)
