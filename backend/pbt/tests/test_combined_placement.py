import json
from unittest.mock import patch

from django.test import Client, TransactionTestCase, override_settings

from question_bank.models import AudioAsset
from ..models import Ability, AbilityResponse
from .test_placement import ANSWERS, ME, START, PlacementFixtures, post


OVERVIEW = "/api/me/abilities/"
MODE = {"mode": "combined"}
CLAIM = {**MODE, "claim": True}


@override_settings(TOPIQ_GA4_API_SECRET="")
class CombinedPlacementTests(PlacementFixtures, TransactionTestCase):
    def complete(self, client, reading, listening):
        state = post(client, START, MODE).json()
        for section, path in (("reading", reading), ("listening", listening)):
            for index, bit in enumerate(path, 1):
                self.assertEqual(set(state), {"section", "status", "answeredCount", "question"})
                self.assertEqual(state["section"], section)
                self.assertEqual(post(client, START, MODE).json(), state)
                question = state["question"]
                self.assertEqual(question["position"], index)
                self.assertNotIn("SECRET", str(question))
                self.assertFalse({"correctAnswer", "explanation", "isCorrect", "difficulty", "_itemVersion"} & question.keys())
                if section == "listening":
                    self.assertEqual(question["audioUrl"], "https://example.invalid/audio.mp3")
                    self.assertFalse(question["passage"])
                answer = {**MODE, "version": question["version"], "selectedOption": int(bit) + 1}
                state = post(client, ANSWERS, answer).json()
                self.assertEqual(post(client, ANSWERS, answer).json(), state)
                conflict = post(client, ANSWERS, {**answer, "selectedOption": 4})
                self.assertEqual(conflict.status_code, 409)
        return state

    def test_two_plus_two_and_private_overview(self):
        self.assertEqual(Client().get(OVERVIEW).status_code, 401)
        initial = self.client.get(OVERVIEW)
        self.assertIn("no-store", initial.headers["Cache-Control"])
        self.assertIsNone(initial.json()["topik"])
        self.assertEqual(initial.json()["listening"]["status"], "not_started")
        self.assertEqual(post(self.client, START, {"mode": "writing"}).status_code, 400)
        done = self.complete(self.client, "10", "01")
        self.assertEqual(done, {"status": "completed", "answeredCount": 4})
        self.assertEqual(post(self.client, START, MODE).json(), done)
        result = self.client.get(OVERVIEW).json()
        self.assertEqual(result["topik"], {"scoreSum": 98, "minGrade": 3, "maxGrade": 4})
        for section, expected, exam in (("reading", 48, self.exam), ("listening", 50, self.listen_exam)):
            summary = result[section]
            self.assertEqual(summary["initialLevel"], expected)
            self.assertEqual(summary["level"], expected)
            self.assertEqual(summary["answeredCount"], 2)
            self.assertEqual(summary["recommendedExamId"], str(exam.pk))
        self.assertEqual(self.client.get(ME).json()["level"], 48)
        self.assertEqual(AbilityResponse.objects.filter(position=7).count(), 2)
        self.assertIsNone(self.member_client(False).get(OVERVIEW).json()["topik"])

    def test_skip_completed_reading_and_reject_changed_audio(self):
        self.place()
        self.assertEqual(post(self.client, START, MODE).json()["section"], "listening")
        partial = self.client.get(OVERVIEW).json()
        self.assertIsNone(partial["topik"])
        self.assertEqual(partial["listening"]["status"], "in_progress")
        first = post(self.client, START, MODE).json()["question"]
        AudioAsset.objects.update(file_sha256="a" * 64)
        stale = {**MODE, "version": first["version"], "selectedOption": 2}
        self.assertEqual(post(self.client, ANSWERS, stale).status_code, 503)
        self.assertEqual(self.client.get(OVERVIEW).json(), partial)
        self.assertFalse(AbilityResponse.objects.filter(section="listening").exists())

    @override_settings(TOPIQ_GA4_API_SECRET="synthetic", TOPIQ_GA4_DEBUG=False)
    @patch("accounts.analytics.send_event")
    def test_combined_guest_claim_preserves_reading_and_tracks_once(self, send):
        self.place()
        before = self.client.get(OVERVIEW).json()["reading"]
        guest = Client()
        guest.cookies["_ga"] = "GA1.1.123.456"
        done = self.complete(guest, "111", "111")
        self.assertEqual(done, {"status": "login_required", "answeredCount": 6})
        self.assertEqual(post(guest, START, CLAIM).status_code, 401)
        self.assertEqual(guest.get(OVERVIEW).status_code, 401)
        self.assertEqual(AbilityResponse.objects.count(), 2)
        guest.force_login(self.user)
        result = post(guest, START, CLAIM).json()
        self.assertEqual(post(guest, START, CLAIM).json(), result)
        self.assertEqual(result["reading"], before)
        self.assertEqual(result["listening"]["level"], 70)
        separate = result.pop("guestResult")
        self.assertEqual(separate["reading"]["level"], 67)
        self.assertEqual(separate["listening"]["level"], 70)
        self.assertEqual(separate["topik"], {"scoreSum": 132, "minGrade": 4, "maxGrade": 5})
        self.assertEqual(result, guest.get(OVERVIEW).json())
        self.assertEqual(AbilityResponse.objects.count(), 5)
        batches = [json.loads(call.args[1])["events"] for call in send.call_args_list]
        self.assertEqual([len(batch) for batch in batches], [1, 2, 1, 1])
        events = [event for batch in batches for event in batch]
        self.assertEqual(events, [
            {"name": "level_start", "params": {"level_name": "reading_placement"}},
            {"name": "level_end", "params": {"level_name": "reading_placement", "success": 1}},
            {"name": "level_start", "params": {"level_name": "listening_placement"}},
            {"name": "level_end", "params": {"level_name": "listening_placement", "success": 1}},
            {"name": "ability_result_claim", "params": {}},
        ])

    def test_unauthenticated_completion_then_login_and_low_estimate(self):
        guest = Client()
        self.complete(guest, "000", "000")
        self.assertFalse(Ability.objects.exists())
        self.user.email = "placement@example.invalid"
        self.user.save(update_fields=["email"])
        login = post(guest, "/api/auth/login/", {"email": self.user.email, "password": "synthetic-test-only"})
        self.assertEqual(login.status_code, 200)
        with patch("pbt.placement.separate_guest_result") as separate:
            result = post(guest, START, CLAIM).json()
            separate.assert_not_called()
        self.assertNotIn("guestResult", result)
        self.assertEqual(result["topik"], {"scoreSum": 66, "minGrade": 0, "maxGrade": 3})
        self.assertEqual(guest.get(OVERVIEW).json(), result)

    @override_settings(TOPIQ_GA4_API_SECRET="synthetic", TOPIQ_GA4_DEBUG=True)
    @patch("accounts.analytics.send_event")
    def test_history_can_complete_both_sections_in_one_committed_batch(self, send):
        for exam, second in ((self.exam, 32), (self.listen_exam, 14)):
            path = self.exam_answers([(7, 2), (second, 1)], exam=exam)
            self.client.post(path + "submit/")
        self.client.cookies["_ga"] = "GA1.1.123.456"
        done = post(self.client, START, MODE).json()
        self.assertEqual(done, {"status": "completed", "answeredCount": 4})
        self.assertEqual(post(self.client, START, MODE).json(), done)
        send.assert_called_once()
        events = json.loads(send.call_args.args[1])["events"]
        self.assertEqual(events, [
            {"name": name, "params": {"level_name": section + "_placement", "debug_mode": True,
                                      "engagement_time_msec": 1, **extra}}
            for section in ("reading", "listening")
            for name, extra in (("level_start", {}), ("level_end", {"success": 1}))
        ])

    def test_legacy_guest_can_claim_reading_and_continue_listening(self):
        guest = Client()
        state = post(guest, START).json()
        for option in (2, 1):
            state = post(guest, ANSWERS, {"version": state["question"]["version"], "selectedOption": option}).json()
        guest.force_login(self.user)
        result = post(guest, START, CLAIM).json()
        self.assertEqual(result["reading"]["level"], 48)
        self.assertIsNone(result["topik"])
        self.assertEqual(post(guest, START, MODE).json()["section"], "listening")

    def test_legacy_claim_does_not_hide_a_separate_guest_result(self):
        self.place()
        guest = Client()
        state = post(guest, START).json()
        for _ in range(3):
            state = post(guest, ANSWERS, {"version": state["question"]["version"], "selectedOption": 2}).json()
        guest.force_login(self.user)
        result = post(guest, START, CLAIM).json()
        self.assertEqual(result["reading"]["level"], 48)
        self.assertEqual(result["guestResult"]["reading"]["level"], 67)
        self.assertIsNone(result["guestResult"]["listening"])
        self.assertIsNone(result["guestResult"]["topik"])
        self.assertEqual(result, post(guest, START, CLAIM).json())

    @override_settings(TOPIQ_GA4_API_SECRET="synthetic", TOPIQ_GA4_DEBUG=False)
    @patch("accounts.analytics.send_event")
    def test_listening_submission_only_updates_its_own_scale(self, send):
        self.complete(self.client, "10", "10")
        self.client.cookies["_ga"] = "GA1.1.123.456"
        initial = self.client.get(OVERVIEW).json()
        path = self.exam_answers([(3, 2), (7, 1), (9, 2), (47, 1)], exam=self.listen_exam)
        self.assertEqual(self.client.get(OVERVIEW).json(), initial)
        for _ in range(2):
            self.assertEqual(self.client.post(path + "submit/").status_code, 200)
        final = self.client.get(OVERVIEW).json()
        self.assertEqual(initial["reading"], final["reading"])
        self.assertEqual(final["listening"]["initialLevel"], 50)
        self.assertGreater(final["topik"]["scoreSum"], initial["topik"]["scoreSum"])
        result = self.client.get(path + "result/").json()
        self.assertNotIn("readingAbilityChange", result)
        self.assertEqual(result["listeningAbilityChange"], {"before": 50, "after": 57, "addedCount": 1})
        events = [json.loads(call.args[1])["events"][0] for call in send.call_args_list]
        self.assertEqual(events, [{"name": "listening_ability_update", "params": {}}])
