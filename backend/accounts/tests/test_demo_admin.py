from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.contrib.admin.models import LogEntry
from django.contrib.auth.models import Permission, User
from django.db import IntegrityError
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from accounts.models import CreditAccount, CreditPurchase, CreditTransaction, DemoAccess
from pbt.models import Attempt, Exam
from writing.models import Evaluation


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class DemoAdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.operator = User.objects.create_superuser(username="demo-operator", date_joined=timezone.now() - timedelta(days=2))
        cls.add_url = reverse("admin:accounts_demoaccess_add")
        cls.list_url = reverse("admin:accounts_demoaccess_changelist")

    def setUp(self):
        self.client.force_login(self.operator)
        self.now = timezone.localtime().replace(microsecond=0)
        self.password = uuid4().hex
        self.payload = {
            "email": " Demo@EXAMPLE.invalid ", "label": "제품 시연",
            "password1": self.password, "password2": self.password,
            **self.expiry(4),
        }

    def expiry(self, days):
        end = self.now + timedelta(days=days)
        return {"expires_at_0": end.strftime("%Y-%m-%d"), "expires_at_1": end.strftime("%H:%M:%S")}

    def issue(self):
        self.assertRedirects(self.client.post(self.add_url, self.payload), self.list_url)
        demo = DemoAccess.objects.select_related("user").get()
        self.edit_url = reverse("admin:accounts_demoaccess_change", args=[demo.pk])
        return demo

    def test_default_and_custom_expiry_new_user_and_single_grant(self):
        with patch("django.utils.timezone.now", return_value=self.now):
            page = self.client.get(self.add_url)
            form = page.context["adminform"].form
            self.assertEqual(form.instance.expires_at, self.now + timedelta(days=7))
        self.assertNotContains(page, 'name="user"')
        self.assertContains(page, 'name="expires_at_0"')
        demo = self.issue()
        self.assertEqual(demo.expires_at, self.now + timedelta(days=4))
        self.assertEqual(demo.user.email, "demo@example.invalid")
        self.assertTrue(demo.user.check_password(self.password))
        self.assertFalse(demo.user.is_staff or demo.user.is_superuser)
        visitor = Client()
        profile = visitor.post("/api/auth/login/", {"email": demo.user.email, "password": self.password},
                               content_type="application/json").json()["user"]
        self.assertEqual((profile["nickname"], profile["isDemo"]), ("TOPIQ", True))
        self.assertEqual(visitor.get("/api/credits/").json()["available"], 500)
        self.assertFalse(CreditPurchase.objects.exists())
        self.assertEqual(CreditAccount.objects.get(user=demo.user).balance, 500)
        entry = CreditTransaction.objects.get()
        self.assertEqual((entry.account_id, entry.actor_id, entry.amount, entry.kind), (demo.pk, self.operator.pk, 500, "grant"))
        self.assertNotIn(demo.user.email, LogEntry.objects.get().object_repr)
        self.assertNotIn(self.password, LogEntry.objects.get().change_message)
        self.assertContains(self.client.get(reverse("admin:accounts_creditaccount_changelist")), "Demo (Plus)")
        # A retried request cannot convert an existing user or issue credits twice.
        self.assertContains(self.client.post(self.add_url, self.payload), "이미 사용 중인 이메일")
        self.assertEqual(CreditTransaction.objects.count(), 1)

    def test_bad_credentials_protected_member_and_rollback(self):
        member = User.objects.create_user(username="ordinary", email="existing@example.invalid")
        for invalid in (
            {"email": "Existing@Example.invalid", "user": member.pk}, {"password2": "conflict"},
            {"password1": "1", "password2": "1"}, self.expiry(-1),
        ):
            page = self.client.post(self.add_url, self.payload | invalid)
            self.assertTrue(page.context["adminform"].form.errors)
            self.assertNotContains(page, self.password)
        with patch("accounts.admin.grant", side_effect=IntegrityError("synthetic")):
            response = self.client.post(self.add_url, self.payload, follow=True)
        self.assertContains(response, "저장을 완료하지 못했습니다")
        self.assertFalse(User.objects.filter(email="demo@example.invalid").exists())
        self.assertFalse(DemoAccess.objects.exists())
        self.assertFalse(CreditTransaction.objects.exists())

    def test_adjustments_keep_balance_and_reactivation_revokes_old_sessions(self):
        demo = self.issue()
        visitor = Client()
        visitor.force_login(demo.user)
        active = {"label": demo.label, "is_active": "on"}
        for days in (2, 12, -1):
            self.assertRedirects(self.client.post(self.edit_url, active | self.expiry(days)), self.list_url)
            demo.refresh_from_db()
            self.assertEqual(demo.expires_at, self.now + timedelta(days=days))
        for blocked in ({}, {"password1": self.password, "password2": self.password}):
            page = self.client.post(self.edit_url, active | self.expiry(1) | blocked)
            self.assertIn("password1", page.context["adminform"].form.errors)
        new_password = uuid4().hex
        renewed = active | self.expiry(5) | {"password1": new_password, "password2": new_password}
        self.assertRedirects(self.client.post(self.edit_url, renewed), self.list_url)
        self.assertEqual(visitor.get("/api/auth/me/").status_code, 401)
        demo.user.refresh_from_db()
        self.assertTrue(demo.user.check_password(new_password))
        self.assertRedirects(self.client.post(self.edit_url, {"label": demo.label, **self.expiry(6)}), self.list_url)
        demo.user.refresh_from_db()
        self.assertFalse(demo.user.is_active)
        self.assertContains(self.client.post(self.edit_url, active | self.expiry(7)), "새 임시 비밀번호")
        self.assertEqual(CreditTransaction.objects.count(), 1)
        self.assertEqual(CreditAccount.objects.get(user=demo.user).balance, 500)

    def test_demo_permissions_and_no_reactivation_through_standard_admin(self):
        demo = self.issue()
        self.assertEqual(self.client.post(reverse("admin:auth_user_change", args=[demo.pk]), {}).status_code, 403)
        self.assertEqual(self.client.post(reverse("admin:accounts_demoaccess_delete", args=[demo.pk]), {}).status_code, 403)
        viewer = User.objects.create_user(username="demo-viewer", is_staff=True)
        viewer.user_permissions.add(*Permission.objects.filter(codename__in=["view_demoaccess", "add_demoaccess"]))
        self.client.force_login(viewer)
        self.assertContains(self.client.get(self.edit_url), demo.user.email)
        self.assertEqual(self.client.post(self.edit_url, {}).status_code, 403)
        self.assertEqual(self.client.post(self.add_url, self.payload).status_code, 403)

    def test_dashboard_excludes_demo_activity_even_after_expiry(self):
        demo = self.issue()
        exam = Exam.objects.create(source_set_id=uuid4(), title="읽기", section="reading", display_order=1)
        attempt = Attempt.objects.create(
            exam=exam, user=demo.user, title=exam.title, section="reading", mode="practice",
            started_at=self.now, status="submitted", submitted_at=self.now,
        )
        attempt.items.create(position=1, source_item_id=uuid4(), correct_answer=1, snapshot={},
                             selected_option=1, answered_at=self.now)
        Evaluation.objects.create(user=demo.user, set_id=uuid4(), type_slot=51, question_snapshot={}, answer={},
                                  credit_cost=0, status="processing", expires_at=demo.expires_at)
        DemoAccess.objects.update(expires_at=self.now)
        page = self.client.get(reverse("admin:index"))
        self.assertContains(page, self.list_url)
        self.assertEqual([metric["value"] for metric in page.context["dashboard_metrics"]], [0, 0, 0])
        for metric in page.context["dashboard_metrics"]:
            if metric["url"]:
                self.assertEqual(self.client.get(metric["url"]).context["cl"].result_count, 0)
        self.assertEqual(self.client.get(reverse("admin:writing_evaluation_changelist")).context["cl"].result_count, 1)
        self.assertEqual(sum(row["count"] for row in page.context["response_week"]), 0)
