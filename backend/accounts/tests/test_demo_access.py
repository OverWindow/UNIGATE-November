from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from accounts.models import CreditPurchase, DemoAccess, GoogleIdentity, PlusFreeTrial
from accounts.plans import current_plan, has_active_plan
from pbt.models import Attempt, Exam
from pbt.tests.test_core import BankFixtures
from vocabulary.views import can_access_set

from .test_core import FAST_HASHERS, PASSWORD


@override_settings(DJANGO_ENV="production", PASSWORD_HASHERS=FAST_HASHERS)
class DemoAccessTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="demo", email="demo@example.invalid", password=PASSWORD,
        )
        self.demo = DemoAccess.objects.create(user=self.user, label="Preview")

    def post(self, path, **data):
        return self.client.post(path, data, content_type="application/json")

    def login(self):
        return self.post("/api/auth/login/", email=self.user.email, password=PASSWORD)

    def set_expiry(self, delta):
        deadline = (timezone.now() + delta).replace(microsecond=0)
        DemoAccess.objects.filter(pk=self.demo.pk).update(expires_at=deadline)
        return deadline

    def test_editing_the_deadline_applies_to_open_sessions_without_changing_billing(self):
        self.assertTrue(self.login().json()["user"]["isDemo"])
        for days in (2, 10):
            deadline = self.set_expiry(timedelta(days=days))
            profile = self.client.get("/api/auth/me/").json()["user"]
            self.assertEqual(parse_datetime(profile["plusEndsAt"]), deadline)
            self.assertTrue(profile["isDemo"])
            self.assertTrue(can_access_set(self.user, SimpleNamespace(set_number=4)))
            self.assertEqual(current_plan(self.user.pk), (None, None))
        self.assertEqual(self.client.get("/api/credits/").status_code, 200)
        self.assertEqual(self.client.get("/api/credits/transactions/").status_code, 200)
        self.set_expiry(timedelta(0))
        self.assertFalse(has_active_plan(self.user.pk))
        self.assertEqual(self.client.get("/api/credits/").status_code, 401)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.login().status_code, 401)
        self.set_expiry(timedelta(days=1))
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.login().status_code, 200)

    def test_suspended_user_cannot_log_in_or_keep_access_with_a_future_deadline(self):
        self.assertEqual(self.login().status_code, 200)
        get_user_model().objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertFalse(has_active_plan(self.user.pk))
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.login().status_code, 401)

    @patch("accounts.payments.stripe_client")
    def test_demo_cannot_initiate_payments_trials_or_manage_billing(self, stripe):
        self.client.force_login(self.user)
        for method, path in [
            ("get", "plans/"), ("post", "plans/purchases/"), ("get", "subscriptions/me/"),
            ("post", "subscriptions/me/plan-change/"), ("delete", "subscriptions/me/plan-change/"),
            ("post", "credits/billing-portal/"), ("get", "credits/price/"),
            ("get", "credits/purchases/"), ("post", "credits/purchases/"),
            ("get", f"credits/purchases/{uuid4()}/"), ("post", f"credits/purchases/{uuid4()}/refund/"),
        ]:
            with self.subTest(path=path, method=method):
                response = getattr(self.client, method)(f"/api/{path}")
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json()["error"], "demo_restricted")
        stripe.assert_not_called()
        self.assertFalse(CreditPurchase.objects.exists())
        self.assertFalse(PlusFreeTrial.objects.exists())

    @patch("accounts.passwords.send_password_email")
    def test_demo_password_cannot_be_changed_or_reset_by_email(self, send):
        path = "/api/auth/password/request/"
        response = self.post(path, purpose="reset", email=self.user.email)
        self.assertEqual(response.status_code, 202)
        self.client.force_login(self.user)
        self.assertEqual(self.post(path, purpose="change", current_password=PASSWORD).status_code, 403)
        send.assert_not_called()

    @override_settings(GOOGLE_CLIENT_ID="test")
    @patch("accounts.google_views.verify_credential")
    def test_demo_email_does_not_offer_google_linking(self, verify):
        nonce = self.post("/api/auth/google/start/").json()["nonce"]
        verify.return_value = {"nonce": nonce, "sub": "synthetic", "email": self.user.email}
        response = self.post("/api/auth/google/", credential="synthetic")
        self.assertEqual(response.status_code, 409)
        self.assertNotIn("google_pending", self.client.session)
        self.assertFalse(GoogleIdentity.objects.exists())


class DemoExamTests(BankFixtures, TransactionTestCase):
    def test_plus_only_attempts_open_without_a_purchase_and_stop_at_expiry(self):
        demo = DemoAccess.objects.create(user=self.user, label="Preview")
        for exam_format in ("pbt", "ibt"):
            if exam_format == "ibt":
                Exam.objects.create(source_set_id=self.make_set("reading", "ibt").pk, exam_format="ibt",
                                    section="reading", title="First", display_order=1, is_published=True)
            later = Exam.objects.create(source_set_id=self.make_set("reading", exam_format).pk,
                                        exam_format=exam_format, section="reading", title="Plus",
                                        display_order=2, is_published=True)
            base = f"/api/{exam_format}/"
            exams = self.client.get(base + "exams/").json()["exams"]
            row = next(exam for exam in exams if exam["id"] == str(later.pk))
            self.assertFalse(row["freeAvailable"])
            self.assertTrue(row["accessible"])
            response = self.client.post(base + "attempts/", {"examId": str(later.pk), "mode": "practice"},
                                        content_type="application/json")
            self.assertEqual(response.status_code, 201)

        demo.expires_at = timezone.now()
        demo.save(update_fields=["expires_at"])
        self.assertEqual(Attempt.objects.count(), 2)
        for attempt in Attempt.objects.all():
            self.assertEqual(self.client.get(f"/api/{attempt.exam_format}/attempts/{attempt.pk}/").status_code, 401)
        self.assertFalse(CreditPurchase.objects.exists())
