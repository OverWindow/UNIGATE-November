import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch

from django.contrib.sessions.models import Session
from django.db import connections
from django.test import Client, TransactionTestCase, override_settings
from django.utils import timezone

from accounts.models import DemoAccess
from accounts.tests.test_core import AuthClientMixin
from ..models import Ability, AbilityResponse
from .test_placement import PlacementFixtures, START, ANSWERS, ME, post


@override_settings(TOPIQ_GA4_API_SECRET="")
class GuestPlacementTests(PlacementFixtures, TransactionTestCase):
    def finish_guest(self, guest, options):
        state = post(guest, START).json()
        for index, option in enumerate(options):
            self.assertEqual(set(state), {"status", "answeredCount", "question"})
            self.assertEqual((state["status"], state["answeredCount"]), ("in_progress", index))
            question = state["question"]
            self.assertEqual(question["position"], index + 1)
            self.assertFalse({"correctAnswer", "explanation", "isCorrect", "difficulty", "_itemVersion"} & question.keys())
            answer = {"version": question["version"], "selectedOption": option}
            result = post(guest, ANSWERS, answer)
            self.assertIn("no-store", result.headers["Cache-Control"])
            state = result.json()
            self.assertEqual(post(guest, ANSWERS, answer).json(), state)
        self.assertEqual(state, {"status": "login_required", "answeredCount": len(options)})
        self.assertEqual(guest.get(ME).status_code, 401)

    def assert_expired(self, client):
        result = post(client, START, {"claim": True})
        self.assertEqual(result.status_code, 409)
        self.assertEqual(result.json()["error"], "placement_expired")

    @override_settings(TOPIQ_GA4_API_SECRET="synthetic", TOPIQ_GA4_DEBUG=False)
    @patch("accounts.analytics.send_event")
    def test_login_rotates_session_and_claims_once_without_leaking_results(self, send):
        guest = Client()
        guest.cookies["_ga"] = "GA1.1.123.456"
        self.finish_guest(guest, (2, 1))
        self.assertEqual(post(guest, START, {"claim": True}).status_code, 401)
        self.assertFalse(Ability.objects.exists())
        self.assertFalse(AbilityResponse.objects.exists())
        original = guest.session.session_key
        self.user.email = "placement@example.invalid"
        self.user.save(update_fields=["email"])
        login = post(guest, "/api/auth/login/", {"email": self.user.email, "password": "synthetic-test-only"})
        self.assertEqual(login.status_code, 200)
        self.assertNotEqual(guest.session.session_key, original)
        state = post(guest, START, {"claim": True}).json()
        self.assertEqual((state["status"], state["level"], state["band"]), ("completed", 48, "standard"))
        self.assertEqual(post(guest, START, {"claim": True}).json(), state)
        self.assertEqual(guest.get(ME).json(), state)
        self.assertEqual(list(AbilityResponse.objects.order_by("pk").values_list("position", flat=True)), [7, 32])
        events = [json.loads(call.args[1])["events"][0] for call in send.call_args_list]
        self.assertEqual(events, [
            {"name": "level_start", "params": {"level_name": "reading_placement"}},
            {"name": "level_end", "params": {"level_name": "reading_placement", "success": 1}},
            {"name": "reading_result_claim", "params": {}},
        ])

    def test_guest_version_is_session_bound_and_resume_does_not_change_the_answer(self):
        guest, other = Client(), Client()
        first = post(guest, START).json()["question"]
        post(other, START)
        answer = {"version": first["version"], "selectedOption": 2}
        self.assertEqual(post(other, ANSWERS, answer).status_code, 409)
        second = post(guest, ANSWERS, answer).json()
        self.assertEqual(post(guest, ANSWERS, answer | {"selectedOption": 1}).status_code, 409)
        self.assertEqual(post(guest, START).json(), second)
        self.assertEqual(second["answeredCount"], 1)

    def test_simultaneous_final_answers_and_claims_are_idempotent(self):
        guest = Client()

        def concurrent(path, data):
            barrier = Barrier(2)

            def send(_):
                client = Client()
                client.cookies.update(guest.cookies)
                try:
                    barrier.wait(timeout=10)
                    return post(client, path, data).json()
                finally:
                    connections.close_all()

            with ThreadPoolExecutor(max_workers=2) as pool:
                first, retry = pool.map(send, range(2))
            self.assertEqual(first, retry)
            return first

        first = post(guest, START).json()["question"]
        second = post(guest, ANSWERS, {"version": first["version"], "selectedOption": 1}).json()["question"]
        done = concurrent(ANSWERS, {"version": second["version"], "selectedOption": 2})
        self.assertEqual(done, {"status": "login_required", "answeredCount": 2})
        guest.force_login(self.user)
        self.assertEqual(concurrent(START, {"claim": True})["level"], 48)
        self.assertEqual(Ability.objects.count(), 1)
        self.assertEqual(AbilityResponse.objects.count(), 2)

    def test_signup_claims_three_answers_and_blocks_a_second_account(self):
        guest = Client()
        self.finish_guest(guest, (2, 2, 2))
        pointer = guest.session["reading_placement"]
        signup = post(guest, "/api/auth/signup/", AuthClientMixin().payload())
        self.assertEqual(signup.status_code, 201)
        result = post(guest, START, {"claim": True}).json()
        self.assertEqual((result["level"], result["band"], result["answeredCount"]), (67, "challenge", 3))
        session = self.client.session
        session["reading_placement"] = pointer
        session.save()
        self.assert_expired(self.client)
        self.assertEqual(self.client.get(ME).json()["status"], "not_started")
        self.assertEqual(AbilityResponse.objects.filter(user_id=signup.json()["user"]["id"]).count(), 3)

    def test_existing_completed_or_unfinished_profile_is_preserved(self):
        member = post(self.client, START).json()
        for count, option in enumerate((2, 1), 1):
            with self.subTest(count=count):
                answer = {"version": member["question"]["version"], "selectedOption": option}
                member = post(self.client, ANSWERS, answer).json()
                before = self.client.get(ME).json()
                guest = Client()
                self.finish_guest(guest, (1, 1, 1))
                guest.force_login(self.user)
                claimed = post(guest, START, {"claim": True}).json()
                self.assertEqual(claimed["guestResult"], {"level": 30, "band": "basic"})
                self.assertEqual(claimed["status"], "completed" if count == 2 else "in_progress")
                self.assertEqual(guest.get(ME).json(), before)
                self.assertEqual(post(self.client, START).json(), member)
                self.assertEqual(AbilityResponse.objects.count(), count)

    def test_missing_incomplete_or_expired_session_cannot_create_a_profile(self):
        self.assert_expired(self.client)
        partial = Client()
        post(partial, START)
        partial.force_login(self.user)
        self.assert_expired(partial)
        guest = Client()
        self.finish_guest(guest, (2, 1))
        Session.objects.filter(pk=guest.session["reading_placement"]).update(expire_date=timezone.now() - timedelta(seconds=1))
        guest.force_login(self.user)
        self.assert_expired(guest)
        self.assertFalse(Ability.objects.exists())
        self.assertFalse(AbilityResponse.objects.exists())

    def test_guest_csrf_and_demo_restrictions(self):
        csrf = Client(enforce_csrf_checks=True)
        for path in (START, ANSWERS):
            self.assertEqual(post(csrf, path).status_code, 403)
        guest = Client()
        self.finish_guest(guest, (1, 2))
        DemoAccess.objects.create(user=self.user, label="Synthetic")
        guest.force_login(self.user)
        self.assertEqual(post(guest, START, {"claim": True}).status_code, 403)
        self.assertFalse(Ability.objects.exists())
        self.assertFalse(AbilityResponse.objects.exists())
