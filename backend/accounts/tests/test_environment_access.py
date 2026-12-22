from unittest.mock import patch
from uuid import uuid4

from django.test import SimpleTestCase, override_settings

from .test_core import AuthClientMixin


@override_settings(DJANGO_ENV="test", GOOGLE_CLIENT_ID="synthetic", STRIPE_WEBHOOK_SECRET="synthetic",
                   TOPIQ_GA4_API_SECRET="synthetic", SESSION_ENGINE="django.contrib.sessions.backends.signed_cookies")
class TestEnvironmentAccessTests(AuthClientMixin, SimpleTestCase):
    def setUp(self):
        self.client, self.token = self.csrf_client()
        self.client.cookies["_ga"] = "GA1.1.123.456"

    def assert_restricted(self, response):
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json(), {"error": "test_restricted"})
        self.assertIn("no-store", response["Cache-Control"])

    def test_anonymous_session_reports_test_environment(self):
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 401)
        self.assertIs(response.json()["isTestEnvironment"], True)

    @patch("accounts.google_views.verify_credential")
    def test_google_disabled_even_with_a_client_id(self, verify):
        response = self.post("/api/auth/google/start/", {})
        self.assertEqual(response.json(), {"enabled": False})
        self.assertFalse(response.wsgi_request.session.modified)
        for suffix in ("", "link/", "signup/"):
            with self.subTest(suffix=suffix):
                self.assert_restricted(self.post("/api/auth/google/" + suffix, {}))
        verify.assert_not_called()

    @patch("accounts.analytics.send_event")
    @patch("accounts.email_delivery.send_transactional_email")
    def test_signup_email_and_password_actions_do_not_send_mail_or_events(self, deliver, event):
        email = "learner@example.invalid"
        for _ in range(2):
            self.assert_restricted(self.post("/api/auth/email/send/", {"email": email}))
        self.assert_restricted(self.post("/api/auth/password/request/", {"purpose": "reset", "email": email}))
        self.assert_restricted(self.post("/api/auth/password/request/", {"purpose": "change"}))
        self.assert_restricted(self.post("/api/auth/password/confirm/", {"token": "previously-issued"}))
        deliver.assert_not_called()
        event.assert_not_called()

    @patch("accounts.analytics.send_event")
    @patch("accounts.payments.stripe.Webhook.construct_event")
    @patch("accounts.payments.stripe_client")
    def test_billing_and_webhooks_do_not_reach_stripe_or_send_events(self, stripe, webhook, event):
        purchase = f"/api/credits/purchases/{uuid4()}/"
        for path in ("/api/plans/", "/api/subscriptions/me/", "/api/credits/price/",
                     "/api/credits/purchases/", purchase):
            with self.subTest(path=path):
                self.assert_restricted(self.client.get(path))
        for path in ("/api/plans/purchases/", "/api/credits/purchases/", "/api/credits/billing-portal/",
                     "/api/subscriptions/me/plan-change/", purchase + "refund/", "/api/payments/stripe/webhook/"):
            with self.subTest(path=path):
                self.assert_restricted(self.post(path, {}))
        self.assert_restricted(self.post("/api/plans/purchases/", {"action": "confirm_trial"}))
        self.assert_restricted(self.client.delete("/api/subscriptions/me/plan-change/", HTTP_X_CSRFTOKEN=self.token))
        stripe.assert_not_called()
        webhook.assert_not_called()
        event.assert_not_called()

    @patch("accounts.google_views.record_attempt", return_value=0)
    def test_development_and_production_keep_their_existing_behavior(self, record_attempt):
        for environment in ("development", "production"):
            with self.subTest(environment=environment), self.settings(DJANGO_ENV=environment):
                self.assertNotIn("isTestEnvironment", self.client.get("/api/auth/me/").json())
                self.assertIs(self.post("/api/auth/google/start/", {}).json()["enabled"], True)
                self.assertEqual(self.post("/api/auth/email/send/", {}).status_code, 400)
                self.assertEqual(self.post("/api/auth/password/request/", {}).status_code, 400)
                self.assertEqual(self.client.get("/api/plans/").status_code, 401)
