import hmac
import json
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from io import StringIO
from threading import Barrier
from unittest.mock import Mock, patch

import stripe
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import DatabaseError, close_old_connections, connection
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from accounts.credits import account_with_monthly_credits
from accounts.models import PLAN_AMOUNTS, CreditAccount, CreditPurchase, CreditTransaction, PlusFreeTrial
from accounts.payments import checkout, checkout_customer
from accounts.plans import current_plan


PURCHASES = "/api/credits/purchases/"
PRICE = "/api/credits/price/"
PORTAL = "/api/credits/billing-portal/"
MY_SUBSCRIPTION = "/api/subscriptions/me/"
WEBHOOK = "/api/payments/stripe/webhook/"
SIGNING_SECRET = "local-unit-test-signing-value"
CHECKOUT_URL = "https://checkout.stripe.com/c/pay/test-session"
SESSION_ID = "cs_test_credit_purchase"
PRICE_ID = "price_FixtureCreditTopUp"
AMOUNT = 7500
TEST_SETTINGS = {
    "DJANGO_ENV": "production",
    "STRIPE_SECRET_KEY": "local-unit-test-api-value",
    "STRIPE_WEBHOOK_SECRET": SIGNING_SECRET,
    "STRIPE_TRIAL_FINGERPRINT_KEY": "test-only-card-digest-key",
    "STRIPE_PRICE_ID": PRICE_ID,
    "STRIPE_PLAN_PRICE_IDS": {1: "price_one", 3: "price_three", 6: "price_six"},
    "TOPIQ_PUBLIC_URL": "https://topiq.example.invalid",
}


def stripe_price(**changes):
    return stripe.Price.construct_from({
        "id": PRICE_ID, "active": True, "type": "one_time", "billing_scheme": "per_unit",
        "currency": "krw", "unit_amount": AMOUNT, "unit_amount_decimal": str(AMOUNT),
        "custom_unit_amount": None, "transform_quantity": None, **changes,
    }, None)


def plan_price(months, amount, price_id):
    return stripe_price(id=price_id, unit_amount=amount, unit_amount_decimal=str(amount), type="recurring",
                        recurring={"interval": "month", "interval_count": months, "usage_type": "licensed"})


def post_webhook(client, order, event_type="checkout.session.completed", *, signing_secret=SIGNING_SECRET, created=None, **changes):
    session = {
        "object": "checkout.session", "id": SESSION_ID, "mode": "payment",
        "metadata": {"credit_purchase_id": str(order.pk)}, "payment_status": "paid",
        "amount_total": AMOUNT, "currency": "krw", "status": "complete", **changes,
    }
    return signed_event(client, event_type, session, created=created, signing_secret=signing_secret)


def signed_event(client, event_type, data, *, created=None, signing_secret=SIGNING_SECRET):
    event = {"id": f"evt_{uuid.uuid4().hex}", "object": "event", "type": event_type,
             "created": int(time.time()) if created is None else created, "data": {"object": data}}
    payload = json.dumps(event, separators=(",", ":")).encode()
    timestamp = str(int(time.time()))
    signature = hmac.digest(signing_secret.encode(), timestamp.encode() + b"." + payload, "sha256").hex()
    return client.post(WEBHOOK, payload, content_type="application/json",
                       HTTP_STRIPE_SIGNATURE=f"t={timestamp},v1={signature}")


def plan_invoice(order, invoice_id, reason, start, end):
    sub = "sub_fixture"
    return {"id": invoice_id, "object": "invoice", "status": "paid", "amount_paid": order.amount,
            "currency": "krw", "customer": "cus_fixture_owner", "billing_reason": reason,
            "parent": {"subscription_details": {"metadata": {"credit_purchase_id": str(order.pk)}, "subscription": sub}},
            "lines": {"data": [{"amount": order.amount, "quantity": 1, "period": {"start": start, "end": end},
                "pricing": {"price_details": {"price": order.stripe_price_id}},
                "parent": {"subscription_item_details": {"subscription": sub, "proration": False}}}]}}


def changed_plan_invoice(order, invoice_id, reason, months, start, end, change_at):
    price_id = TEST_SETTINGS["STRIPE_PLAN_PRICE_IDS"][months]
    bill = plan_invoice(order, invoice_id, reason, int(start.timestamp()), int(end.timestamp()))
    bill["amount_paid"] = PLAN_AMOUNTS[months]
    bill["parent"]["subscription_details"]["metadata"].update({
        "topiq_plan_price": price_id, "topiq_plan_months": str(months), "topiq_change_at": str(int(change_at.timestamp())),
    })
    line = bill["lines"]["data"][0]
    line["amount"] = PLAN_AMOUNTS[months]
    line["pricing"]["price_details"]["price"] = price_id
    return bill


@override_settings(**TEST_SETTINGS)
class CreditPurchaseTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="purchase-owner")
        self.wallet = CreditAccount.objects.create(user=self.user, balance=150, reserved=20)
        self.client = Client(enforce_csrf_checks=True)
        self.client.force_login(self.user)
        self.csrf = self.client.get("/api/csrf/").json()["csrfToken"]
        self.attempt_id = str(uuid.uuid4())
        stripe_client = self.enterContext(patch("accounts.payments.stripe.StripeClient"))
        self.customers = stripe_client.return_value.v1.customers
        self.customers.create.return_value.id = "cus_fixture_owner"
        self.portals = stripe_client.return_value.v1.billing_portal.sessions
        self.portals.create.return_value.url = "https://billing.stripe.com/p/session/fixture"
        self.prices = stripe_client.return_value.v1.prices
        self.prices.retrieve.return_value = stripe_price()
        self.sessions = stripe_client.return_value.v1.checkout.sessions
        self.subscriptions = stripe_client.return_value.v1.subscriptions
        self.schedules = stripe_client.return_value.v1.subscription_schedules
        session = stripe.checkout.Session.construct_from({"id": SESSION_ID, "url": CHECKOUT_URL, "status": "open"}, None)
        self.sessions.create.return_value = session
        self.sessions.retrieve.return_value = session

    def post_attempt(self, price_id=PRICE_ID, **extra):
        return self.client.post(PURCHASES, {"attemptId": self.attempt_id, "priceId": price_id, **extra},
                                content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf)

    def new_order(self):
        response = self.post_attempt()
        self.assertIn(response.status_code, (200, 201))
        return CreditPurchase.objects.get(pk=response.json()["id"])

    def assert_wallet(self, balance, entries):
        self.wallet.refresh_from_db()
        self.assertEqual((self.wallet.balance, self.wallet.reserved), (balance, 20))
        self.assertEqual(CreditTransaction.objects.filter(account=self.wallet, kind="purchase").count(), entries)

    def post_plan(self, months, price_id):
        payload = {"months": months, "priceId": price_id, "attemptId": self.attempt_id}
        if months == 1:
            payload["offer"] = "monthly_trial"
        return self.client.post("/api/plans/purchases/", payload,
                                content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf)

    def test_plan_catalog_and_each_checkout_match_the_advertised_price(self):
        self.assertEqual(Client().get("/api/plans/").status_code, 401)
        self.assertEqual(Client().post("/api/plans/purchases/").status_code, 401)
        self.assertEqual(self.client.post("/api/plans/purchases/", {}, content_type="application/json").status_code, 403)
        catalog = self.client.get("/api/plans/").json()
        self.assertFalse(catalog["active"])
        self.assertIsNone(catalog["currentPlanMonths"])
        self.assertIsNone(catalog["endsAt"])
        self.assertEqual([(p["months"], p["amount"], p["bonusCredits"]) for p in catalog["plans"]],
                         [(1, 9900, 400), (3, 23900, 400), (6, 43900, 400)])
        for offer in catalog["plans"]:
            months, amount, price_id = offer["months"], offer["amount"], offer["priceId"]
            self.attempt_id = str(uuid.uuid4())
            self.prices.retrieve.return_value = plan_price(months, amount, price_id)
            self.sessions.create.return_value = stripe.checkout.Session.construct_from({
                "id": f"cs_plan_{months}", "url": CHECKOUT_URL, "status": "open",
            }, None)
            self.sessions.retrieve.side_effect = lambda session_id: stripe.checkout.Session.construct_from({
                "id": session_id, "url": CHECKOUT_URL, "status": "open",
            }, None)
            result = self.post_plan(months, price_id)
            self.assertEqual(result.status_code, 201)
            order = CreditPurchase.objects.get(pk=result.json()["id"])
            self.assertEqual((order.plan_months, order.amount, order.credits, order.plan_starts_at), (months, amount, 400, None))
            params = self.sessions.create.call_args.args[0]
            if months == 1:
                self.assertEqual(params["mode"], "subscription")
                self.assertIs(params["allow_promotion_codes"], True)
                self.assertEqual(params["line_items"], [{"price": price_id, "quantity": 1}])
                self.assertEqual(params["subscription_data"]["trial_period_days"], 7)
                self.assertEqual(params["subscription_data"]["metadata"]["credit_purchase_id"], str(order.pk))
            else:
                self.assertEqual(params["mode"], "subscription")
                self.assertIs(params["allow_promotion_codes"], True)
                self.assertNotIn("payment_method_types", params)
                self.assertEqual(params["line_items"], [{"price": price_id, "quantity": 1}])
                self.assertEqual(params["subscription_data"]["metadata"], {"credit_purchase_id": str(order.pk)})
            self.assertNotIn("invoice_creation", params)
            self.assertEqual(params["success_url"], f"https://topiq.example.invalid/plans?purchase={order.pk}")
            self.assertEqual(self.post_plan(months, price_id).status_code, 200)
            self.assertEqual(self.post_attempt(price_id).status_code, 409)
        self.assertEqual(self.sessions.create.call_count, 3)
        self.assertEqual(self.sessions.expire.call_count, 2)
        self.customers.create.assert_called_once()
        result = self.client.post(PORTAL, {"from": "plans"}, content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(self.portals.create.call_args.args[0]["return_url"], "https://topiq.example.invalid/plans")

    def test_plan_rejects_wrong_amount_type_and_stale_or_missing_prices(self):
        for months in (True, "1", 2):
            self.assertEqual(self.post_plan(months, "price_one").status_code, 400)
        for change in ({"unit_amount": 7500}, {"type": "one_time"}, {"recurring": {"interval": "year"}},
                       {"recurring": {"interval": "month", "interval_count": 3, "usage_type": "licensed"}}):
            self.prices.retrieve.return_value = stripe_price(**(plan_price(1, 9900, "price_one").to_dict() | change))
            self.assertEqual(self.post_plan(1, "price_one").status_code, 503)
        self.prices.retrieve.return_value = plan_price(1, 9900, "price_one")
        self.assertEqual(self.post_plan(1, "price_six").status_code, 409)
        with self.settings(STRIPE_PLAN_PRICE_IDS={}):
            self.assertEqual(self.post_plan(1, "price_one").status_code, 503)
            self.assertIsNone(self.client.get("/api/plans/").json()["plans"][0]["priceId"])
        self.sessions.create.assert_not_called()
        self.assertFalse(CreditPurchase.objects.exists())

    @override_settings(STRIPE_TRIAL_FINGERPRINT_KEY="")
    def test_missing_card_comparison_key_disables_only_monthly_checkout(self):
        offers = self.client.get("/api/plans/").json()["plans"]
        self.assertEqual([offer["priceId"] for offer in offers], [None, "price_three", "price_six"])
        self.prices.retrieve.return_value = plan_price(1, 9900, "price_one")
        self.assertEqual(self.post_plan(1, "price_one").status_code, 503)
        self.sessions.create.assert_not_called()

    def test_subscription_details_are_private_and_separate_from_plan_offers(self):
        self.assertEqual(Client().get(MY_SUBSCRIPTION).status_code, 401)
        free = {"active": False, "currentPlanMonths": None, "endsAt": None, "subscription": None,
                "canOpenBillingPortal": False, "canChangePlan": False, "scheduledChange": None,
                "nextBillingAt": None, "planChangeUnavailable": False}
        self.assertEqual(self.client.get(MY_SUBSCRIPTION).json(), free)
        self.prices.retrieve.return_value = plan_price(3, 23900, "price_three")
        order = CreditPurchase.objects.get(pk=self.post_plan(3, "price_three").json()["id"])
        self.assertEqual(self.client.get(MY_SUBSCRIPTION).json(), free | {"canOpenBillingPortal": True})
        now = int(time.time())
        bill = plan_invoice(order, "in_my_subscription", "subscription_create", now - 60, now + 3600)
        self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 200)
        self.subscriptions.retrieve.side_effect = stripe.APIConnectionError("test read unavailable")
        response = self.client.get(MY_SUBSCRIPTION)
        self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(response.json(), {
            "active": True, "currentPlanMonths": 3,
            "endsAt": datetime.fromtimestamp(now + 3600, UTC).isoformat().replace("+00:00", "Z"),
            "subscription": {"state": "active", "months": 3}, "canOpenBillingPortal": True,
            "canChangePlan": False, "scheduledChange": None, "nextBillingAt": None, "planChangeUnavailable": True,
        })
        self.client.force_login(get_user_model().objects.create_user(username="another-subscription-owner"))
        self.assertEqual(self.client.get(MY_SUBSCRIPTION, {"user_id": self.user.pk}).json(), free)

    def test_discounted_subscription_records_actual_charge_and_accepts_undiscounted_renewal(self):
        self.prices.retrieve.return_value = plan_price(3, 23900, "price_three")
        order = CreditPurchase.objects.get(pk=self.post_plan(3, "price_three").json()["id"])
        now = int(time.time())
        first = plan_invoice(order, "in_discounted", "subscription_create", now - 60, now + 3600)
        renewal = plan_invoice(order, "in_regular_renewal", "subscription_cycle", now + 3600, now + 7200)
        first.update(amount_paid=11950, total_discount_amounts=[{"amount": 11950}])
        self.assertEqual(signed_event(self.client, "invoice.paid", first | {"amount_paid": 1}).status_code, 400)
        for bill in (first, first, renewal):
            self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 200)
        order.refresh_from_db()
        self.assertEqual((order.amount, order.status, order.subscription_state), (11950, "fulfilled", "active"))
        self.assertEqual(CreditPurchase.objects.get(stripe_invoice_id=renewal["id"]).amount, 23900)
        self.assertEqual(self.client.get("/api/credits/").json()["balance"], 550)

    def test_subscription_renewals_and_cancellation_with_reordered_webhooks(self):
        # This monthly subscription predates mandatory trials.
        self.prices.retrieve.return_value = plan_price(1, 9900, "price_one")
        order = self.pending_subscription()
        self.wallet.stripe_customer_id = "cus_fixture_owner"
        self.wallet.save(update_fields=["stripe_customer_id"])
        order.stripe_session_id = SESSION_ID
        order.save(update_fields=["stripe_session_id"])
        order_id = str(order.pk)
        self.attempt_id = str(uuid.uuid4())
        metadata = {"credit_purchase_id": order_id}
        sub = {"id": "sub_fixture", "object": "subscription", "metadata": metadata, "customer": "cus_fixture_owner"}
        now = int(time.time())
        first = plan_invoice(order, "in_initial", "subscription_create", now - 10, now + 100)
        renewal = plan_invoice(order, "in_renewal", "subscription_cycle", now + 100, now + 200)
        self.assertEqual(signed_event(self.client, "invoice.paid", first | {"customer": "cus_other"}).status_code, 400)
        self.assertEqual(signed_event(self.client, "invoice.paid", first | {"amount_paid": 1}).status_code, 400)
        # A renewal may arrive before both the original invoice and Checkout.
        self.assertEqual(signed_event(self.client, "invoice.paid", renewal).status_code, 200)
        self.assertFalse(self.client.get("/api/plans/").json()["active"])
        self.assertEqual(self.client.get("/api/credits/").json()["balance"], 150)
        for bill in (first, renewal, first):
            self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 200)
        self.assertEqual(post_webhook(self.client, order, mode="subscription", customer=sub["customer"],
                                     amount_total=9900).status_code, 200)
        self.assertEqual(self.client.get("/api/credits/").json()["balance"], 550)
        self.assertEqual(CreditPurchase.objects.filter(stripe_invoice_id__isnull=False).count(), 2)
        self.assertEqual(self.client.get("/api/plans/").json()["subscription"], {"state": "active", "months": 1})
        self.assertEqual(self.post_plan(1, "price_one").status_code, 409)
        # Stripe delivers the latest subscription state even for an old notification.
        for latest, state in [({"status": "past_due"}, "past_due"),
                              ({"status": "active", "cancel_at_period_end": True}, "ending")]:
            self.subscriptions.retrieve.return_value = stripe.Subscription.construct_from(sub | latest, None)
            self.assertEqual(signed_event(self.client, "customer.subscription.updated", sub).status_code, 200)
            self.assertEqual(self.client.get("/api/plans/").json()["subscription"]["state"], state)
            self.assertEqual(self.client.get(MY_SUBSCRIPTION).json()["subscription"]["state"], state)
        self.assertEqual(signed_event(self.client, "invoice.payment_failed", first).status_code, 200)
        self.assertEqual(signed_event(self.client, "customer.subscription.deleted", sub | {"status": "canceled"}).status_code, 200)
        self.assertEqual(signed_event(self.client, "customer.subscription.updated", sub).status_code, 200)
        details = self.client.get(MY_SUBSCRIPTION).json()
        self.assertIsNone(details["subscription"])
        self.assertTrue(details["canOpenBillingPortal"])
        response = self.client.post(PORTAL, {"from": "settings/subscription"},
                                    content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf)
        self.assertEqual(response.json(), {"portalUrl": self.portals.create.return_value.url})
        self.portals.create.assert_called_once_with({
            "customer": "cus_fixture_owner", "return_url": "https://topiq.example.invalid/settings/subscription",
        })
        data = self.client.get("/api/plans/").json()
        self.assertIsNone(data["subscription"])
        self.assertTrue(data["active"])
        self.assertEqual(data["currentPlanMonths"], 1)
        with patch("accounts.plans.timezone.now", return_value=datetime.fromtimestamp(now + 200, UTC)):
            self.assertFalse(self.client.get("/api/plans/").json()["active"])
            self.assertEqual(self.client.get("/api/credits/").json()["balance"], 950)
            self.assertEqual(CreditPurchase.objects.get(stripe_invoice_id="in_renewal").credited_months, 1)
        self.assert_wallet(950, 0)

    def test_quarterly_credits_follow_local_month_ends_and_survive_missed_visits_and_renewal(self):
        self.prices.retrieve.return_value = plan_price(3, 23900, "price_three")
        order = CreditPurchase.objects.get(pk=self.post_plan(3, "price_three").json()["id"])
        # Local Jan 31, 00:30. February clamps to leap day; March returns to the 31st.
        start = datetime(2024, 1, 30, 15, 30, tzinfo=UTC)
        second = datetime(2024, 2, 28, 15, 30, tzinfo=UTC)
        third = datetime(2024, 3, 30, 15, 30, tzinfo=UTC)
        end = datetime(2024, 4, 29, 15, 30, tzinfo=UTC)
        bill = plan_invoice(order, "in_first", "subscription_create", int(start.timestamp()), int(end.timestamp()))
        self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 200)
        self.assert_wallet(550, 0)
        for at, expected in [(second - timedelta(seconds=1), 550), (second, 950), (second, 950),
                             (third - timedelta(seconds=1), 950)]:
            with patch("accounts.credits.timezone.now", return_value=at):
                self.assertEqual(self.client.get("/api/credits/").json()["balance"], expected)
                self.assertEqual(self.client.get("/api/plans/").json()["currentPlanMonths"], 3)
        renewal_end = datetime(2024, 7, 30, 15, 30, tzinfo=UTC)
        renewal = plan_invoice(order, "in_second", "subscription_cycle", int(end.timestamp()), int(renewal_end.timestamp()))
        for invoice in (renewal, bill, renewal):
            self.assertEqual(signed_event(self.client, "invoice.paid", invoice).status_code, 200)
        with patch("accounts.credits.timezone.now", return_value=renewal_end + timedelta(days=1)):
            entries = self.client.get("/api/credits/transactions/").json()["transactions"]
            self.assertEqual([row["amount"] for row in entries], [400] * 6)
            self.assertEqual(self.client.get("/api/credits/").json(), {"balance": 2550, "reserved": 20, "available": 2530, "pendingRefundCredits": 0})
            self.assertIsNone(self.client.get("/api/plans/").json()["currentPlanMonths"])
        self.assertEqual(list(CreditPurchase.objects.values_list("credited_months", flat=True)), [3, 3])

    def pending_subscription(self, months=1):
        return CreditPurchase.objects.create(user=self.user, attempt_id=self.attempt_id, amount=PLAN_AMOUNTS[months],
            credits=400, plan_months=months, stripe_price_id=TEST_SETTINGS["STRIPE_PLAN_PRICE_IDS"][months],
            subscription_state="checkout")

    def test_changed_interval_uses_each_invoices_booked_terms_and_monthly_credits(self):
        order = self.pending_subscription()
        CreditAccount.objects.filter(pk=self.user.pk).update(stripe_customer_id="cus_fixture_owner")
        feb, mar, jun, dec = (datetime(2026, month, 10, tzinfo=UTC) for month in (2, 3, 6, 12))
        first = plan_invoice(order, "in_month", "subscription_create", int(feb.timestamp()), int(mar.timestamp()))
        quarter = changed_plan_invoice(order, "in_quarter", "subscription_update", 3, mar, jun, mar)
        half = changed_plan_invoice(order, "in_half", "subscription_cycle", 6, jun, dec, jun)
        next_jun = jun.replace(year=jun.year + 1)
        renewal = changed_plan_invoice(order, "in_renew", "subscription_cycle", 6, dec, next_jun, jun)
        # An old booking remains billable after the catalog rotates to new Stripe Price IDs.
        with self.settings(STRIPE_PLAN_PRICE_IDS={}):
            for bill in (half, first, renewal, quarter, quarter, half):
                self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 200)
        self.assertEqual(list(CreditPurchase.objects.order_by("plan_starts_at").values_list(
            "plan_months", "amount", "stripe_price_id",
        )), [(1, 9900, "price_one"), (3, 23900, "price_three"), (6, 43900, "price_six"), (6, 43900, "price_six")])
        for at, months, balance in ((mar - timedelta(seconds=1), 1, 550), (mar, 3, 950),
                                    (jun - timedelta(seconds=1), 3, 1750), (jun, 6, 2150)):
            with patch("accounts.plans.timezone.now", return_value=at):
                self.assertEqual(current_plan(self.user.pk), (months, next_jun))
                self.assertEqual(account_with_monthly_credits(self.user.pk).balance, balance)

    def test_changed_invoice_requires_full_paid_charge_and_matching_scheduled_terms(self):
        order = self.pending_subscription()
        CreditAccount.objects.filter(pk=self.user.pk).update(stripe_customer_id="cus_fixture_owner")
        start, end = (datetime(2026, month, 10, tzinfo=UTC) for month in (3, 6))
        bill = changed_plan_invoice(order, "in_changed", "subscription_cycle", 3, start, end, start)
        self.assertEqual(signed_event(self.client, "invoice.payment_failed", bill).status_code, 200)
        self.assertEqual(signed_event(self.client, "invoice.paid", bill | {"status": "open"}).status_code, 400)
        self.assertEqual(signed_event(self.client, "invoice.paid", bill | {"amount_paid": 9900}).status_code, 400)
        self.assertEqual(signed_event(self.client, "invoice.paid", bill | {"billing_reason": "subscription_create"}).status_code, 400)
        line = bill["lines"]["data"][0]
        line["parent"]["subscription_item_details"]["proration"] = True
        self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 400)
        line["parent"]["subscription_item_details"]["proration"] = False
        metadata = bill["parent"]["subscription_details"]["metadata"]
        metadata["topiq_plan_price"] = "price_other"
        self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 400)
        metadata.pop("topiq_change_at")
        self.assertEqual(signed_event(self.client, "invoice.paid", bill).status_code, 400)
        self.assertEqual(signed_event(self.client, "invoice.paid", bill | {"billing_reason": "subscription_update"}).status_code, 200)
        self.assertFalse(CreditPurchase.objects.filter(status="fulfilled").exists())
        self.assertFalse(CreditTransaction.objects.exists())

    def test_subscription_update_releases_only_applied_schedule(self):
        order = self.pending_subscription()
        CreditAccount.objects.filter(pk=self.user.pk).update(stripe_customer_id="cus_fixture_owner")
        metadata = {"credit_purchase_id": str(order.pk), "topiq_plan_months": "3",
                    "topiq_plan_price": "price_three", "topiq_change_at": "50"}
        sub = {"id": "sub_fixture", "object": "subscription", "status": "active", "customer": "cus_fixture_owner",
               "schedule": "sub_sched_test", "metadata": metadata,
               "items": {"data": [{"price": plan_price(3, 23900, "price_three").to_dict(), "quantity": 1}]}}
        phases = [{"start_date": 20, "end_date": 50, "items": [{"price": "price_one", "quantity": 1}]},
                  {"start_date": 50, "end_date": 150, "items": [{"price": "price_three", "quantity": 1}], "metadata": metadata}]
        schedule = {"id": "sub_sched_test", "status": "active", "subscription": sub["id"], "customer": sub["customer"],
                    "end_behavior": "release", "metadata": {"topiq_order": str(order.pk)}, "phases": phases}
        self.subscriptions.retrieve.return_value = stripe.Subscription.construct_from(sub, None)
        event = {key: sub[key] for key in ("id", "object", "customer", "metadata")}
        for current_start in (20, 50):
            self.schedules.retrieve.return_value = stripe.SubscriptionSchedule.construct_from(
                schedule | {"current_phase": {"start_date": current_start}}, None)
            self.assertEqual(signed_event(self.client, "customer.subscription.updated", event).status_code, 200)
            self.assertEqual(self.schedules.release.call_count, int(current_start == 50))
        self.schedules.release.assert_called_once_with(schedule["id"], {"preserve_cancel_date": True})

    def test_subscription_key_conflict_recovers_matching_open_complete_or_expired_session(self):
        order = self.pending_subscription(months=3)
        self.sessions.create.side_effect = stripe.IdempotencyError("fixture parameter mismatch", http_status=400)
        other = stripe.checkout.Session.construct_from({"metadata": {"credit_purchase_id": str(uuid.uuid4())}}, None)
        for status, expected_url in (("open", CHECKOUT_URL), ("complete", None), ("expired", None)):
            with self.subTest(status=status):
                CreditPurchase.objects.filter(pk=order.pk).update(stripe_session_id=None)
                session = stripe.checkout.Session.construct_from({"id": SESSION_ID, "status": status, "url": CHECKOUT_URL,
                    "metadata": {"credit_purchase_id": str(order.pk)}}, None)
                self.sessions.list.return_value.auto_paging_iter.return_value = [other, session]
                self.sessions.create.reset_mock()
                response = self.post_plan(3, "price_three")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["checkoutUrl"], expected_url)
                self.assertEqual(self.sessions.list.call_args.args[0]["customer"], "cus_fixture_owner")
                self.sessions.create.assert_called_once()
                order.refresh_from_db()
                self.assertEqual(order.stripe_session_id, SESSION_ID)
                self.assertEqual(order.status, "expired" if status == "expired" else "pending")

    def test_missing_subscription_session_reuses_replacement_key_after_lost_response(self):
        order = self.pending_subscription(months=3)
        mismatch = stripe.APIError("fixture parameter mismatch", http_status=409,
                                   json_body={"error": {"type": "idempotency_error"}})
        self.sessions.list.return_value.auto_paging_iter.return_value = []
        self.sessions.create.side_effect = [mismatch, stripe.APIConnectionError("fixture lost response"),
                                            mismatch, self.sessions.create.return_value]
        self.assertEqual(self.post_plan(3, "price_three").status_code, 503)
        self.assertEqual(self.post_plan(3, "price_three").json()["checkoutUrl"], CHECKOUT_URL)
        original, replacement, original_retry, replacement_retry = self.sessions.create.call_args_list
        self.assertEqual(original.kwargs["options"]["idempotency_key"], str(order.pk))
        self.assertNotEqual(original.kwargs, replacement.kwargs)
        self.assertEqual(original.args, replacement.args)
        self.assertEqual((original, replacement), (original_retry, replacement_retry))
        self.assertEqual(self.post_plan(3, "price_three").json()["checkoutUrl"], CHECKOUT_URL)
        self.sessions.retrieve.assert_called_once_with(SESSION_ID)
        self.assertEqual(self.sessions.create.call_count, 4)
        self.assertEqual(CreditPurchase.objects.count(), 1)

    def test_subscription_lookup_failure_or_busy_key_never_creates_a_replacement(self):
        order = self.pending_subscription(months=3)
        self.sessions.create.side_effect = stripe.IdempotencyError("fixture parameter mismatch", http_status=400)
        self.sessions.list.side_effect = stripe.APIConnectionError("fixture lookup unavailable")
        self.assertEqual(self.post_plan(3, "price_three").status_code, 503)
        self.sessions.list.assert_called_once()
        self.sessions.create.assert_called_once()
        self.sessions.list.reset_mock()
        self.sessions.create.side_effect = stripe.IdempotencyError("fixture concurrent request", http_status=400,
            json_body={"error": {"type": "idempotency_error", "code": "idempotency_key_in_use"}})
        self.assertEqual(self.post_plan(3, "price_three").status_code, 503)
        self.sessions.list.assert_not_called()
        self.assertEqual(self.sessions.create.call_count, 2)
        order.refresh_from_db()
        self.assertEqual((order.status, order.stripe_session_id), ("pending", None))

    def test_subscription_recovers_completed_checkout_after_lost_creation_response(self):
        self.prices.retrieve.return_value = plan_price(3, 23900, "price_three")
        self.wallet.stripe_customer_id = "cus_fixture_owner"
        self.wallet.save(update_fields=["stripe_customer_id"])
        order = self.pending_subscription(months=3)
        CreditPurchase.objects.filter(pk=order.pk).update(created_at=timezone.now() - timedelta(days=2))
        recovered = stripe.checkout.Session.construct_from({"id": SESSION_ID, "status": "complete",
            "metadata": {"credit_purchase_id": str(order.pk)}}, None)
        self.sessions.list.return_value.auto_paging_iter.return_value = [recovered]
        response = self.post_plan(3, "price_three")
        self.assertEqual(response.json(), {"id": str(order.pk), "status": "pending", "checkoutUrl": None})
        order.refresh_from_db()
        self.assertEqual(order.stripe_session_id, SESSION_ID)
        self.attempt_id = str(uuid.uuid4())
        self.prices.retrieve.return_value = plan_price(6, 43900, "price_six")
        self.sessions.retrieve.return_value = recovered
        self.assertEqual(self.post_plan(6, "price_six").json()["error"], "plan_in_use")
        self.sessions.create.assert_not_called()

    def test_subscription_closes_open_legacy_checkout(self):
        self.prices.retrieve.return_value = plan_price(1, 9900, "price_one")
        legacy = CreditPurchase.objects.create(user=self.user, attempt_id=uuid.uuid4(), amount=9900, credits=400,
            plan_months=1, stripe_session_id="cs_legacy")
        self.sessions.retrieve.return_value = stripe.checkout.Session.construct_from({"id": "cs_legacy", "status": "open"}, None)
        self.assertEqual(self.post_plan(1, "price_one").status_code, 201)
        self.sessions.expire.assert_called_once_with("cs_legacy")
        legacy.refresh_from_db()
        self.assertEqual(legacy.status, "expired")

    def test_rollout_command_expires_only_uncompleted_legacy_monthly_checkouts(self):
        def order_for(suffix, months):
            user = get_user_model().objects.create_user(username=f"rollout-{suffix}")
            return CreditPurchase.objects.create(user=user, attempt_id=uuid.uuid4(), amount=PLAN_AMOUNTS[months],
                credits=400, plan_months=months, subscription_state="checkout", stripe_session_id=f"cs_{suffix}")

        legacy = order_for("open", 1)
        paid = order_for("complete", 1)
        long_term = order_for("quarterly", 3)
        monthly_trial = order_for("trial", 1)
        PlusFreeTrial.objects.create(purchase=monthly_trial, user=monthly_trial.user)
        self.sessions.retrieve.side_effect = lambda session_id: stripe.checkout.Session.construct_from({
            "id": session_id, "status": "complete" if session_id == paid.stripe_session_id else "open",
        }, None)
        path = "accounts.management.commands.expire_legacy_monthly_checkouts.stripe_client"
        with patch(path) as billing:
            billing.return_value.v1.checkout.sessions = self.sessions
            for _ in range(2):
                call_command("expire_legacy_monthly_checkouts", stdout=StringIO())
        self.sessions.expire.assert_called_once_with(legacy.stripe_session_id)
        self.assertEqual(set(CreditPurchase.objects.filter(status="pending").values_list("pk", flat=True)),
                         {paid.pk, long_term.pk, monthly_trial.pk})
        legacy.refresh_from_db()
        self.assertEqual((legacy.status, legacy.subscription_state), ("expired", "ended"))

    def test_legacy_plan_webhooks_calendar_renewal_and_expiry(self):
        # Jan 31, 00:30 in Seoul is still Jan 30 in UTC.
        paid_at = datetime(2026, 1, 30, 15, 30, tzinfo=UTC)
        first_end = datetime(2026, 2, 27, 15, 30, tzinfo=UTC)
        final_end = datetime(2026, 5, 27, 15, 30, tzinfo=UTC)
        for months, amount, start, end, payment in [(1, 9900, paid_at, first_end, paid_at),
                                                     (3, 23900, first_end, final_end, paid_at + timedelta(days=1))]:
            order = CreditPurchase.objects.create(user=self.user, attempt_id=uuid.uuid4(), amount=amount, credits=400,
                                                  plan_months=months, stripe_session_id=f"cs_plan_{months}")
            args = {"created": int(payment.timestamp()), "id": order.stripe_session_id, "amount_total": amount}
            self.assertEqual(post_webhook(self.client, order, payment_status="unpaid", **args).status_code, 200)
            order.refresh_from_db()
            self.assertIsNone(order.plan_starts_at)
            for _ in range(2):
                self.assertEqual(post_webhook(self.client, order, **args).status_code, 200)
            order.refresh_from_db()
            self.assertEqual((order.plan_starts_at, order.plan_ends_at), (start, end))
        for date, active in [(paid_at - timedelta(seconds=1), False), (paid_at, True), (first_end, True), (final_end, False)]:
            with patch("accounts.plans.timezone.now", return_value=date):
                data = self.client.get("/api/plans/").json()
                self.assertEqual(self.client.get(MY_SUBSCRIPTION).json(), {
                    "active": active, "currentPlanMonths": data["currentPlanMonths"],
                    "endsAt": data["endsAt"], "subscription": None, "canOpenBillingPortal": False,
                    "canChangePlan": False, "scheduledChange": None, "nextBillingAt": None, "planChangeUnavailable": False,
                })
                if active:
                    self.prices.retrieve.return_value = plan_price(1, 9900, "price_one")
                    self.assertEqual(self.post_plan(1, "price_one").json()["error"], "plan_in_use")
            self.assertEqual(data["active"], active)
            self.assertEqual(data["endsAt"], final_end.isoformat().replace("+00:00", "Z") if active else None)
        self.assert_wallet(950, 0)
        self.assertEqual(CreditTransaction.objects.filter(kind="plan_bonus", amount=400).count(), 2)

    def test_expired_plan_session_gives_no_credits_or_access(self):
        order = CreditPurchase.objects.create(user=self.user, attempt_id=uuid.uuid4(), amount=9900, credits=400,
                                              plan_months=1, stripe_session_id=SESSION_ID)
        self.assertEqual(post_webhook(self.client, order, "checkout.session.expired", amount_total=9900,
                                      status="expired", payment_status="unpaid").status_code, 200)
        order.refresh_from_db()
        self.assertEqual((order.status, order.plan_ends_at, order.transaction_id), ("expired", None, None))
        self.assertFalse(self.client.get("/api/plans/").json()["active"])
        self.assert_wallet(150, 0)

    def test_quote_uses_configured_stripe_price_and_never_creates_order(self):
        self.assertEqual(Client().get(PRICE).status_code, 401)
        self.prices.retrieve.assert_not_called()
        response = self.client.get(PRICE)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"priceId": PRICE_ID, "amount": AMOUNT, "currency": "krw", "credits": 1000})
        self.prices.retrieve.assert_called_once_with(PRICE_ID)
        self.sessions.create.assert_not_called()
        self.assertFalse(CreditPurchase.objects.exists())

    def test_unavailable_or_unsupported_price_blocks_new_checkout(self):
        for fields in ({"active": False}, {"type": "recurring"}, {"currency": "usd"},
                       {"billing_scheme": "tiered"}, {"unit_amount": None}, {"unit_amount": 0},
                       {"unit_amount_decimal": "7500.5"}, {"custom_unit_amount": {"minimum": 100}},
                       {"transform_quantity": {"divide_by": 2, "round": "up"}}):
            with self.subTest(fields=fields):
                self.prices.retrieve.return_value = stripe_price(**fields)
                self.assertEqual(self.client.get(PRICE).status_code, 503)
                self.assertEqual(self.post_attempt().status_code, 503)
        self.prices.retrieve.side_effect = stripe.APIConnectionError("fixture connection failure")
        self.assertEqual(self.client.get(PRICE).status_code, 503)
        self.assertEqual(self.post_attempt().status_code, 503)
        self.sessions.create.assert_not_called()
        self.assertFalse(CreditPurchase.objects.exists())

    def test_price_change_requires_redisplay_before_checkout(self):
        updated_id = "price_UpdatedCreditTopUp"
        with self.settings(STRIPE_PRICE_ID=updated_id):
            self.prices.retrieve.return_value = stripe_price(id=updated_id, unit_amount=6000, unit_amount_decimal="6000")
            stale = self.post_attempt()
            self.assertEqual(stale.status_code, 409)
            self.assertEqual(stale.json()["error"], "price_changed")
            self.sessions.create.assert_not_called()
            self.assertFalse(CreditPurchase.objects.exists())
            self.assertEqual(self.client.get(PRICE).json(), {
                "priceId": updated_id, "amount": 6000, "currency": "krw", "credits": 1000,
            })
            self.assertEqual(self.post_attempt(updated_id).status_code, 201)
            order = CreditPurchase.objects.get()
            self.assertEqual((order.stripe_price_id, order.amount), (updated_id, 6000))

    def test_missing_price_configuration_leaves_wallet_readable(self):
        with self.settings(STRIPE_PRICE_ID=""):
            self.assertEqual(self.client.get(PRICE).status_code, 503)
            self.assertEqual(self.client.get("/api/credits/").json()["balance"], 150)
            self.assertEqual(self.client.get("/api/credits/transactions/").status_code, 200)
        self.prices.retrieve.assert_not_called()

    def test_create_and_retry_same_attempt_reuse_one_checkout(self):
        order = self.new_order()
        result = self.post_attempt()
        self.assertIn(result.status_code, (200, 201))
        self.assertEqual(result.json(), {"id": str(order.pk), "status": "pending", "checkoutUrl": CHECKOUT_URL})
        self.assertEqual(CreditPurchase.objects.count(), 1)
        self.assertEqual((order.user_id, order.stripe_session_id, order.amount, order.currency, order.credits,
                          order.stripe_price_id), (self.user.pk, SESSION_ID, AMOUNT, "krw", 1000, PRICE_ID))
        self.sessions.create.assert_called_once()
        params = self.sessions.create.call_args.args[0]
        self.assertNotIn("payment_method_types", params)
        self.assertEqual(params["currency"], "krw")
        self.assertEqual(params["customer"], "cus_fixture_owner")
        self.assertIs(params["allow_promotion_codes"], True)
        self.assertEqual(params["invoice_creation"], {"enabled": True})
        self.assertEqual(params["line_items"], [{"price": PRICE_ID, "quantity": 1}])
        self.assertEqual(params["success_url"], f"https://topiq.example.invalid/credits?purchase={order.pk}")
        self.assertEqual(params["cancel_url"], params["success_url"] + "&cancelled=1")
        self.assert_wallet(150, 0)

    def test_customer_creation_reuses_its_key_after_a_lost_response_on_a_different_order(self):
        self.customers.create.side_effect = [
            stripe.APIConnectionError("fixture lost response"), self.customers.create.return_value,
        ]
        self.assertEqual(self.post_attempt().status_code, 503)
        self.sessions.create.assert_not_called()
        self.attempt_id = str(uuid.uuid4())
        self.new_order()
        first, second = self.customers.create.call_args_list
        self.assertEqual(first, second)
        self.assertIn("idempotency_key", first.kwargs["options"])

    def test_existing_checkout_without_customer_can_resume_and_credit(self):
        order = CreditPurchase.objects.create(user=self.user, attempt_id=self.attempt_id, amount=AMOUNT,
                                              stripe_price_id=PRICE_ID, stripe_session_id=SESSION_ID)
        self.assertEqual(self.post_attempt().json()["checkoutUrl"], CHECKOUT_URL)
        self.sessions.retrieve.assert_called_once_with(SESSION_ID)
        self.customers.create.assert_not_called()
        self.sessions.create.assert_not_called()
        self.assertEqual(post_webhook(self.client, order).status_code, 200)
        self.assert_wallet(1150, 1)

    def test_lost_pre_portal_checkout_response_uses_original_idempotency_key(self):
        order = CreditPurchase.objects.create(user=self.user, attempt_id=self.attempt_id, amount=AMOUNT,
                                              stripe_price_id=PRICE_ID)
        self.sessions.create.side_effect = [
            stripe.APIError("fixture parameter mismatch", http_status=409,
                            json_body={"error": {"type": "idempotency_error"}}),
            stripe.IdempotencyError("fixture parameter mismatch", http_status=400), self.sessions.create.return_value,
        ]
        self.assertEqual(self.post_attempt().json()["checkoutUrl"], CHECKOUT_URL)
        current, previous, legacy = self.sessions.create.call_args_list
        self.assertEqual(current.kwargs, previous.kwargs)
        self.assertEqual(previous.kwargs, legacy.kwargs)
        self.assertEqual(current.args[0], previous.args[0] | {"allow_promotion_codes": True})
        self.assertEqual(previous.args[0], legacy.args[0] | {"customer": "cus_fixture_owner", "invoice_creation": {"enabled": True}})
        self.assertEqual(legacy.kwargs["options"]["idempotency_key"], str(order.pk))
        self.assertNotIn("invoice_creation", legacy.args[0])
        self.assertNotIn("customer", legacy.args[0])
        self.assertEqual(post_webhook(self.client, order).status_code, 200)
        self.assert_wallet(1150, 1)

    def test_portal_uses_only_the_signed_in_customer_and_fixed_return_url(self):
        def post(data):
            return self.client.post(PORTAL, data, content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf)

        self.assertEqual(Client().post(PORTAL, {}, content_type="application/json").status_code, 401)
        self.assertEqual(self.client.post(PORTAL, {}, content_type="application/json").status_code, 403)
        self.assertEqual(self.client.get(PORTAL).status_code, 405)
        self.assertEqual(post({"customer": "cus_fixture_other"}).status_code, 400)
        self.assertEqual(post({"return_url": "https://example.invalid"}).status_code, 400)
        self.assertEqual(post({"from": "settings/other"}).status_code, 400)
        self.assertEqual(post({"from": "zh/settings/other"}).status_code, 400)
        self.assertEqual(post({"from": "vi/settings/subscription?next=elsewhere"}).status_code, 400)
        self.assertEqual(post({}).json(), {"portalUrl": None})
        self.customers.create.assert_not_called()
        self.portals.create.assert_not_called()
        self.new_order()
        other = get_user_model().objects.create_user(username="another-portal-owner")
        CreditAccount.objects.create(user=other, stripe_customer_id="cus_fixture_other")
        for user, customer in [(self.user, "cus_fixture_owner"), (other, "cus_fixture_other")]:
            self.client.force_login(user)
            self.csrf = self.client.get("/api/csrf/").json()["csrfToken"]
            with self.settings(STRIPE_PRICE_ID="", STRIPE_WEBHOOK_SECRET=""):
                response = post({})
            self.assertEqual(response.json(), {"portalUrl": self.portals.create.return_value.url})
            self.assertIn("no-store", response["Cache-Control"])
            self.portals.create.assert_called_with({"customer": customer, "return_url": "https://topiq.example.invalid/credits"})
        for prefix in ("", "en/", "id/", "zh/", "vi/"):
            page = f"{prefix}settings/subscription"
            self.assertEqual(post({"from": page}).status_code, 200)
            self.portals.create.assert_called_with({"customer": "cus_fixture_other", "return_url": f"https://topiq.example.invalid/{page}"})
        self.portals.create.side_effect = stripe.APIConnectionError("fixture portal unavailable")
        self.assertEqual(post({}).status_code, 503)

    def test_lost_stripe_response_retries_original_price_even_after_setting_changes(self):
        session = self.sessions.create.return_value
        self.sessions.create.side_effect = [stripe.APIConnectionError("synthetic connection loss"), session]
        self.assertGreaterEqual(self.post_attempt().status_code, 500)
        self.prices.retrieve.reset_mock()
        with self.settings(STRIPE_PRICE_ID="price_UpdatedCreditTopUp"):
            order = self.new_order()
            conflict = self.post_attempt("price_UpdatedCreditTopUp")
            self.assertEqual(conflict.status_code, 409)
        self.prices.retrieve.assert_not_called()
        self.assertEqual(CreditPurchase.objects.count(), 1)
        first, second = self.sessions.create.call_args_list
        self.assertEqual(first, second)
        self.assertEqual(first.kwargs["options"]["idempotency_key"], str(order.pk))
        with self.settings(STRIPE_PRICE_ID="price_UpdatedCreditTopUp"):
            self.assertEqual(post_webhook(self.client, order).status_code, 200)
        self.assert_wallet(1150, 1)

    def test_retry_of_archived_price_requires_new_confirmation_after_definitive_rejection(self):
        self.sessions.create.side_effect = [
            stripe.APIConnectionError("fixture connection failure"),
            stripe.InvalidRequestError("fixture invalid return URL", "success_url", http_status=400),
            stripe.InvalidRequestError("fixture archived price", "line_items[0][price]", http_status=400),
        ]
        self.assertEqual(self.post_attempt().status_code, 503)
        old_order = CreditPurchase.objects.get()
        self.assertIsNone(old_order.stripe_session_id)
        updated_id = "price_UpdatedCreditTopUp"
        with self.settings(STRIPE_PRICE_ID=updated_id):
            self.assertEqual(self.post_attempt().status_code, 503)
            rejected = self.post_attempt()
            self.assertEqual(rejected.status_code, 409)
            self.assertEqual(rejected.json()["error"], "price_changed")
            self.assertEqual(CreditPurchase.objects.count(), 1)
            self.assert_wallet(150, 0)
            self.prices.retrieve.return_value = stripe_price(id=updated_id)
            self.sessions.create.side_effect = None
            self.attempt_id = str(uuid.uuid4())
            self.assertEqual(self.post_attempt(updated_id).status_code, 201)
            self.assertEqual(self.sessions.create.call_args.args[0]["line_items"], [{"quantity": 1, "price": updated_id}])

    def test_order_does_not_accept_client_supplied_price_or_quantity(self):
        for field, value in (("amount", 1), ("credits", 2000), ("currency", "usd")):
            with self.subTest(field=field):
                response = self.client.post(PURCHASES, {"attemptId": self.attempt_id, "priceId": PRICE_ID, field: value},
                                            content_type="application/json", HTTP_X_CSRFTOKEN=self.csrf)
                self.assertEqual(response.status_code, 400)
        self.sessions.create.assert_not_called()
        self.assertFalse(CreditPurchase.objects.exists())

    def test_authentication_csrf_and_order_ownership(self):
        payload = {"attemptId": self.attempt_id, "priceId": PRICE_ID}
        response = self.client.post(PURCHASES, payload, content_type="application/json")
        self.assertEqual(response.status_code, 403)
        guest = Client()
        self.assertEqual(guest.post(PURCHASES, payload, content_type="application/json").status_code, 401)
        self.assertFalse(CreditPurchase.objects.exists())
        order = self.new_order()
        path = f"{PURCHASES}{order.pk}/"
        self.assertEqual(self.client.get(path).json(), {"id": str(order.pk), "status": "pending"})
        self.assertEqual(guest.get(path).status_code, 401)
        guest.force_login(get_user_model().objects.create_user(username="another-owner"))
        self.assertEqual(guest.get(path).status_code, 404)

    def test_paid_webhooks_credit_once_without_browser_return(self):
        order = self.new_order()
        for _ in range(2):
            response = post_webhook(Client(enforce_csrf_checks=True), order)
            self.assertEqual(response.status_code, 200)
        self.assert_wallet(1150, 1)
        order.refresh_from_db()
        entry = CreditTransaction.objects.get(pk=order.transaction_id)
        self.assertEqual((entry.amount, entry.balance_after, entry.reserved_after), (1000, 1150, 20))
        self.assertEqual(self.client.get(f"{PURCHASES}{order.pk}/").json()["status"], "fulfilled")
        self.assertEqual(self.client.get("/api/credits/transactions/").json()["transactions"][0]["kind"], "purchase")

    @override_settings(TOPIQ_GA4_API_SECRET="test-only-secret", TOPIQ_GA4_DEBUG=False)
    def test_discounted_purchase_tracks_once_even_if_analytics_fails(self):
        result = self.post_attempt(gaClientId="1234.5678")
        self.assertEqual(result.status_code, 201)
        order = CreditPurchase.objects.get(pk=result.json()["id"])
        self.assertEqual(order.ga_client_id, "1234.5678")
        with patch("accounts.analytics.urlopen", side_effect=TimeoutError) as send:
            with self.assertLogs("accounts.analytics", level="WARNING"):
                with self.captureOnCommitCallbacks(execute=True):
                    for _ in range(2):
                        response = post_webhook(self.client, order, amount_total=6000, amount_subtotal=AMOUNT,
                                                total_details={"amount_discount": 1500})
                        self.assertEqual(response.status_code, 200)
        send.assert_called_once()
        self.assertEqual(json.loads(send.call_args.args[0].data), {
            "client_id": "1234.5678",
            "events": [{"name": "purchase", "params": {
                "transaction_id": str(order.pk), "currency": "KRW", "value": 6000, "purchase_type": "initial",
                "coupon_applied": 1, "discount_amount": 1500,
                "items": [{"item_id": "credit_pack", "price": 6000, "quantity": 1, "discount": 1500}],
            }}],
        })
        self.assert_wallet(1150, 1)

    def test_two_separate_paid_orders_credit_the_same_wallet_twice(self):
        first = self.new_order()
        self.attempt_id = str(uuid.uuid4())
        second_session = "cs_test_second_credit_purchase"
        self.sessions.create.return_value = stripe.checkout.Session.construct_from({
            "id": second_session, "url": f"https://checkout.stripe.com/c/pay/{second_session}", "status": "open",
        }, None)
        second = self.new_order()
        self.customers.create.assert_called_once()
        self.assertEqual([call.args[0]["customer"] for call in self.sessions.create.call_args_list],
                         ["cus_fixture_owner", "cus_fixture_owner"])
        self.assertNotEqual(first.pk, second.pk)
        for order in (first, second):
            self.assertEqual(post_webhook(self.client, order, id=order.stripe_session_id).status_code, 200)
        self.assert_wallet(2150, 2)
        self.assertEqual(CreditPurchase.objects.filter(user=self.user, status="fulfilled").count(), 2)

    def test_only_a_signed_matching_paid_session_can_credit(self):
        order = self.new_order()
        for changes in ({"signing_secret": "incorrect-test-signature"}, {"currency": "usd"},
                        {"amount_total": 5000}, {"id": "cs_unrelated_session"}):
            with self.subTest(changes=tuple(changes)):
                self.assertEqual(post_webhook(self.client, order, **changes).status_code, 400)
                self.assert_wallet(150, 0)
        self.assertEqual(post_webhook(self.client, order, payment_status="unpaid").status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.status, "pending")
        self.assert_wallet(150, 0)

    def test_expired_unpaid_session_never_credits(self):
        order = self.new_order()
        response = post_webhook(self.client, order, "checkout.session.expired", status="expired", payment_status="unpaid")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(f"{PURCHASES}{order.pk}/").json()["status"], "expired")
        self.assert_wallet(150, 0)

    def test_failed_ledger_insert_rolls_back_and_webhook_can_be_retried(self):
        order = self.new_order()
        with patch.object(CreditTransaction.objects, "create", side_effect=DatabaseError("synthetic ledger failure")):
            result = post_webhook(Client(raise_request_exception=False), order)
        self.assertGreaterEqual(result.status_code, 500)
        self.assert_wallet(150, 0)
        order.refresh_from_db()
        self.assertEqual(order.status, "pending")
        self.assertIsNone(order.transaction_id)
        self.assertEqual(post_webhook(self.client, order).status_code, 200)
        self.assert_wallet(1150, 1)


@override_settings(**TEST_SETTINGS)
class ConcurrentCreditPurchaseTests(TransactionTestCase):
    def test_simultaneous_subscription_retries_share_one_replacement_session(self):
        user = get_user_model().objects.create_user(username="retry-plan-owner")
        CreditAccount.objects.create(user=user, stripe_customer_id="cus_fixture_owner")
        order = CreditPurchase.objects.create(user=user, attempt_id=uuid.uuid4(), amount=9900, credits=400,
            plan_months=1, stripe_price_id="price_one", subscription_state="checkout")
        client = Mock()
        sessions = client.v1.checkout.sessions
        sessions.list.return_value.auto_paging_iter.return_value = []
        ready = Barrier(2, timeout=10)

        def session_for(session_id):
            return stripe.checkout.Session.construct_from({"id": session_id, "url": CHECKOUT_URL, "status": "open"}, None)

        def create(params, *, options):
            key = options["idempotency_key"]
            if key == str(order.pk):
                ready.wait()
                raise stripe.IdempotencyError("fixture parameter mismatch", http_status=400)
            return session_for(f"cs_{key}")

        sessions.create.side_effect = create
        sessions.retrieve.side_effect = session_for

        def retry(_):
            close_old_connections()
            try:
                return checkout(CreditPurchase.objects.get(pk=order.pk), client, retry=True)
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(retry, range(2))), [CHECKOUT_URL, CHECKOUT_URL])
        keys = {call.kwargs["options"]["idempotency_key"] for call in sessions.create.call_args_list}
        keys.remove(str(order.pk))
        self.assertEqual(len(keys), 1)
        order.refresh_from_db()
        self.assertEqual(order.stripe_session_id, f"cs_{keys.pop()}")

    def test_simultaneous_wallet_reads_catch_up_a_six_month_plan_only_once(self):
        user = get_user_model().objects.create_user(username="monthly-credit-owner")
        account = CreditAccount.objects.create(user=user, balance=100)
        first = CreditTransaction.objects.create(account=account, kind="plan_bonus", amount=400, balance_after=400, reserved_after=0)
        now = timezone.now()
        receipt = CreditPurchase.objects.create(user=user, attempt_id=uuid.uuid4(), amount=43900, credits=400,
            plan_months=6, credited_months=1, status="fulfilled", stripe_invoice_id="in_six_months", transaction=first,
            plan_starts_at=now - timedelta(days=200), plan_ends_at=now - timedelta(days=18))
        ready = Barrier(2, timeout=10)

        def read_balance(_):
            close_old_connections()
            try:
                ready.wait()
                return account_with_monthly_credits(user.pk).balance
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(read_balance, range(2))), [2100, 2100])
        receipt.refresh_from_db()
        self.assertEqual(receipt.credited_months, 6)
        self.assertEqual(CreditTransaction.objects.filter(account=account, kind="plan_bonus").count(), 6)

    def test_separate_simultaneous_plan_payments_extend_and_credit_once_each(self):
        user = get_user_model().objects.create_user(username="concurrent-plan-owner")
        orders = [CreditPurchase.objects.create(user=user, attempt_id=uuid.uuid4(), amount=9900, credits=400,
                                                plan_months=1, stripe_session_id=f"cs_plan_{n}") for n in (1, 2)]
        paid = int(timezone.now().timestamp())
        ready = Barrier(2, timeout=10)

        def notify(order):
            close_old_connections()
            try:
                ready.wait()
                return post_webhook(Client(), order, id=order.stripe_session_id, created=paid, amount_total=9900).status_code
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(notify, orders)), [200, 200])
        first, second = CreditPurchase.objects.order_by("plan_starts_at")
        self.assertEqual(first.plan_ends_at, second.plan_starts_at)
        self.assertEqual(CreditAccount.objects.get(user=user).balance, 800)
        self.assertEqual(CreditTransaction.objects.filter(kind="plan_bonus").count(), 2)

    def test_simultaneous_first_checkouts_share_one_stripe_customer(self):
        user = get_user_model().objects.create_user(username="concurrent-portal-owner")
        CreditPurchase.objects.create(user=user, attempt_id=uuid.uuid4(), amount=AMOUNT, stripe_price_id=PRICE_ID)
        ready = Barrier(2, timeout=10)
        customers = Mock()
        customers.create.return_value.id = "cus_concurrent_fixture"

        def get_customer(_):
            close_old_connections()
            try:
                ready.wait()
                return checkout_customer(user.pk, customers)
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(get_customer, range(2))), ["cus_concurrent_fixture"] * 2)
        customers.create.assert_called_once()
        self.assertEqual(CreditAccount.objects.get(user=user).stripe_customer_id, "cus_concurrent_fixture")

    def test_simultaneous_completed_events_post_a_single_ledger_entry(self):
        user = get_user_model().objects.create_user(username="concurrent-purchase-owner")
        order = CreditPurchase.objects.create(user=user, attempt_id=uuid.uuid4(), stripe_price_id=PRICE_ID,
                                              amount=AMOUNT, currency="krw",
                                              credits=1000, status="pending", stripe_session_id=SESSION_ID)
        ready = Barrier(2, timeout=10)

        def notify(_):
            close_old_connections()
            try:
                ready.wait()
                return post_webhook(Client(), order).status_code
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(notify, range(2))), [200, 200])
        self.assertEqual(CreditAccount.objects.get(user=user).balance, 1000)
        self.assertEqual(CreditTransaction.objects.filter(kind="purchase").count(), 1)
        order.refresh_from_db()
        self.assertEqual(order.status, "fulfilled")
