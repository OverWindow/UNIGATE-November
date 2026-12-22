import re
from datetime import datetime, timedelta, timezone
from html import unescape
from unittest.mock import patch
from urllib.parse import urlencode, urljoin, urlsplit
from uuid import uuid4
from zoneinfo import ZoneInfo

from django.contrib.auth import SESSION_KEY, get_user_model
from django.contrib.auth.models import Group, Permission
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.urls import NoReverseMatch, reverse
from django.utils.html import escape, strip_tags

from accounts.models import RateLimit
from item_stats.models import ItemStats
from pbt.bank import BankNotReady
from pbt.models import Attempt, Exam, ExamAttemptFeedback
from writing.models import Evaluation


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class AdminEmailLoginTests(TestCase):
    password = "Synthetic-admin-form-password42!"

    @classmethod
    def setUpTestData(cls):
        cls.staff = get_user_model().objects.create_user(
            username="operator", email="operator@example.invalid", password=cls.password, is_staff=True,
        )

    def test_registered_email_opens_dashboard_with_staff_session(self):
        # Valid emails can exceed the Django username field's 150-character limit.
        email = f"Operator@{'a' * 55}.{'b' * 55}.{'c' * 55}.invalid"
        get_user_model().objects.filter(pk=self.staff.pk).update(email=f" {email} ")
        index = reverse("admin:index")
        login_url = self.client.get(index).url
        page = self.client.get(login_url)
        self.assertContains(page, 'type="email"')
        self.assertIn('maxlength="254"', str(page.context["form"]["username"]))
        self.assertContains(page, "이메일")

        response = self.client.post(login_url, {"username": f" {email.upper()} ", "password": self.password})
        self.assertRedirects(response, index)
        self.assertEqual(self.client.session[SESSION_KEY], str(self.staff.pk))

    def test_usernames_and_accounts_without_admin_access_are_rejected(self):
        users = get_user_model().objects
        users.create_user(username="old-id@example.invalid", password=self.password, is_staff=True)
        users.create_user(username="member", email="member@example.invalid", password=self.password)
        users.create_user(
            username="inactive", email="inactive@example.invalid", password=self.password,
            is_staff=True, is_active=False,
        )
        login_url = reverse("admin:login")
        bad_password = self.client.post(login_url, {"username": self.staff.email, "password": "wrong"})
        self.assertEqual(bad_password.status_code, 200)
        generic_error = bad_password.context["form"].non_field_errors()
        self.assertTrue(generic_error)
        self.assertNotIn(SESSION_KEY, self.client.session)
        rejected_emails = (
            "old-id@example.invalid", "missing@example.invalid", "member@example.invalid", "inactive@example.invalid",
        )
        for email in rejected_emails:
            with self.subTest(email=email):
                response = self.client.post(login_url, {"username": email, "password": self.password})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.context["form"].non_field_errors(), generic_error)
                self.assertNotIn(SESSION_KEY, self.client.session)

        response = self.client.post(login_url, {"username": self.staff.username, "password": self.password})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.context["form"].errors)
        self.assertNotIn(SESSION_KEY, self.client.session)

    def test_ambiguous_email_lookup_does_not_create_a_session(self):
        users = get_user_model().objects
        second = users.create_user(username="other", email="other@example.invalid", password=self.password)
        # The production index prevents storing duplicate normalized emails.
        matches = users.filter(pk__in=[self.staff.pk, second.pk])
        with patch("accounts.forms.users_for_email", return_value=matches):
            response = self.client.post(
                reverse("admin:login"), {"username": self.staff.email, "password": self.password},
            )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.context["form"].non_field_errors())
        self.assertNotIn(SESSION_KEY, self.client.session)


class AdminUiTests(TestCase):
    def test_restricted_staff_see_only_their_permitted_sidebar_links(self):
        cases = (
            ("auth", "view_user", "회원·크레딧", "auth_user_changelist"),
            ("pbt", "add_exam", "시험·피드백", "pbt_exam_add"),
            ("pbt", "view_attemptitem", "시험·피드백", "pbt_attemptitem_changelist"),
            ("item_stats", "view_itemstats", "시험·피드백", "item_stats_itemstats_changelist"),
            ("surveys", "view_surveyresponse", "신청·설문", "surveys_surveyresponse_changelist"),
        )
        for app, codename, heading, route in cases:
            with self.subTest(permission=codename):
                staff = get_user_model().objects.create_user(username=codename, is_staff=True)
                permission = Permission.objects.get(content_type__app_label=app, codename=codename)
                staff.user_permissions.add(permission)
                self.client.force_login(staff)

                response = self.client.get(reverse("admin:index"))
                target = reverse(f"admin:{route}")
                self.assertContains(response, f'href="{target}"')
                sidebar = response.context["sidebar_navigation"]
                self.assertEqual([group["title"] for group in sidebar], [heading])
                self.assertEqual([item["link"] for item in sidebar[0]["items"]], [target])
                self.assertEqual(self.client.get(target).status_code, 200)

    def test_group_add_form_saves_assigned_permissions(self):
        self.client.force_login(get_user_model().objects.create_superuser(username="group-admin"))
        permission = Permission.objects.get(content_type__app_label="pbt", codename="view_exam")
        url = reverse("admin:auth_group_add")
        self.assertContains(self.client.get(url), 'name="permissions"')
        response = self.client.post(url, {"name": "시험 조회", "permissions": [permission.pk]})
        self.assertEqual(response.status_code, 302)
        self.assertTrue(Group.objects.get(name="시험 조회").permissions.filter(pk=permission.pk).exists())

    def test_user_password_can_be_enabled_and_disabled_from_admin_forms(self):
        users = get_user_model().objects
        self.client.force_login(users.create_superuser(username="user-admin"))
        add_url = reverse("admin:auth_user_add")
        self.assertContains(self.client.get(add_url), 'name="usable_password"')
        response = self.client.post(add_url, {"username": "operator", "usable_password": "false"})
        self.assertEqual(response.status_code, 302)
        user = users.get(username="operator")
        self.assertFalse(user.has_usable_password())

        password_url = reverse("admin:auth_user_password_change", args=[user.pk])
        password = "Synthetic-form-password42!"
        response = self.client.post(password_url, {
            "password1": password, "password2": password, "set-password": "1",
        })
        self.assertEqual(response.status_code, 302)
        user.refresh_from_db()
        self.assertTrue(user.check_password(password))

        page = self.client.get(password_url)
        self.assertContains(page, 'name="usable_password"')
        self.assertContains(page, 'name="unset-password"')
        response = self.client.post(password_url, {"usable_password": "false", "unset-password": "1"})
        self.assertEqual(response.status_code, 302)
        user.refresh_from_db()
        self.assertFalse(user.has_usable_password())


class AdminDashboardTests(TestCase):
    def test_today_metrics_use_seoul_dates_and_link_to_matching_rows(self):
        start = datetime(2026, 11, 26, tzinfo=ZoneInfo("Asia/Seoul"))
        day = timedelta(days=1)
        tick = timedelta(microseconds=1)
        before = start - tick
        tomorrow = start + day
        users = get_user_model().objects
        staff = users.create_superuser(username="dashboard-admin", date_joined=start - 7 * day)
        for index, stamp in enumerate([before, start, tomorrow]):
            users.create_user(username=f"signup-{index}", date_joined=stamp)

        exam = Exam.objects.create(source_set_id=uuid4(), title="읽기", section="reading", display_order=1)
        for stamp in [before, start, start + timedelta(minutes=1), start + timedelta(minutes=2), tomorrow, None]:
            Attempt.objects.create(
                exam=exam, user=staff, title=exam.title, section=exam.section, mode="practice",
                started_at=before, status="submitted" if stamp else "in_progress", submitted_at=stamp,
            )
        for stamp in [before, start, tomorrow]:
            evaluation = Evaluation.objects.create(
                user=staff, set_id=uuid4(), type_slot=51, question_snapshot={}, answer={},
                credit_cost=0, status="processing", expires_at=tomorrow,
            )
            Evaluation.objects.filter(pk=evaluation.pk).update(created_at=stamp)

        self.client.force_login(staff)
        # The UTC date is still the previous day at 00:30 in Seoul.
        now = (start + timedelta(minutes=30)).astimezone(timezone.utc)
        with patch("django.utils.timezone.now", return_value=now):
            response = self.client.get(reverse("admin:index"))
        self.assertEqual(response.context["dashboard_date"], start.date())
        metrics = response.context["dashboard_metrics"]
        self.assertEqual([(item["label"], item["value"]) for item in metrics], [
            ("신규 회원", 1), ("모의고사 응시 완료", 3), ("쓰기 평가 요청", 1),
        ])
        self.assertIsNone(metrics[1]["url"])
        self.assertNotContains(response, "안내 PDF 신청 추이")

        for item, route in (
            (metrics[0], "auth_user_changelist"),
            (metrics[2], "writing_evaluation_changelist"),
        ):
            self.assertEqual(urlsplit(item["url"]).path, reverse(f"admin:{route}"))
            self.assertContains(response, f'href="{escape(item["url"])}"')
            listing = self.client.get(item["url"]).context["cl"]
            self.assertEqual(listing.result_count, item["value"])

    def test_dashboard_permissions_control_indicators_chart_and_shortcuts(self):
        cases = (
            ("view_surveyresponse", [], []),
            ("view_attemptitem", [], []),
            ("change_attemptitem", [], []),
            ("view_attempt", ["모의고사 응시 완료"], []),
            ("add_credittransaction", [], ["accounts_creditaccount_grant"]),
            ("view_examattemptfeedback", [], ["pbt_examattemptfeedback_changelist"]),
            ("add_exam", [], []),
        )
        for codename, labels, shortcut_routes in cases:
            with self.subTest(permission=codename):
                staff = get_user_model().objects.create_user(username=codename, is_staff=True)
                staff.user_permissions.add(Permission.objects.get(codename=codename))
                self.client.force_login(staff)
                response = self.client.get(reverse("admin:index"))
                self.assertEqual(response.status_code, 200)
                context = response.context
                self.assertEqual([item["label"] for item in context["dashboard_metrics"]], labels)
                can_view_items = codename == "view_attemptitem"
                self.assertEqual(bool(context["response_week"]), can_view_items)
                self.assertEqual(
                    context["stored_counts"], [{"label": "문항별 응답 기록", "value": 0}] if can_view_items else [],
                )
                if not can_view_items:
                    listing = reverse("admin:pbt_attemptitem_changelist")
                    self.assertNotContains(response, f'href="{listing}"')
                    self.assertEqual(self.client.get(listing).status_code, 403)
                self.assertEqual(
                    [link["url"] for link in context["dashboard_links"]],
                    [reverse(f"admin:{route}") for route in shortcut_routes],
                )

    def test_rate_limit_rows_include_expired_records_and_count_exact_expiry_as_expired(self):
        staff = get_user_model().objects.create_user(username="rate-viewer", is_staff=True)
        staff.user_permissions.add(Permission.objects.get(codename="view_ratelimit"))
        self.client.force_login(staff)
        url = reverse("admin:index")
        label = "인증 시도 제한 기록"
        empty = self.client.get(url)
        self.assertEqual(empty.context["stored_counts"], [
            {"label": label, "value": 0, "active": 0, "expired": 0},
        ])
        self.assertContains(empty, label)
        self.assertNotContains(empty, "문항별 응답 기록")

        now = datetime.now(timezone.utc)
        for index, expiry in enumerate([now - timedelta(days=5), now, now + timedelta(microseconds=1)]):
            RateLimit.objects.create(scope="login", key_hash=f"{index:064x}", attempts=7, expires_at=expiry)
        with patch("django.utils.timezone.now", return_value=now):
            counts = self.client.get(url).context["stored_counts"]
        self.assertEqual(counts, [{"label": label, "value": 3, "active": 1, "expired": 2}])

    def test_item_chart_groups_latest_answer_by_seoul_day_and_keeps_all_rows_in_total(self):
        staff = get_user_model().objects.create_user(username="item-viewer", is_staff=True)
        staff.user_permissions.add(Permission.objects.get(codename="view_attemptitem"))
        self.client.force_login(staff)
        url = reverse("admin:index")
        label = "문항별 응답 기록"
        empty = self.client.get(url)
        self.assertEqual(empty.context["stored_counts"], [{"label": label, "value": 0}])
        self.assertEqual([entry["count"] for entry in empty.context["response_week"]], [0] * 7)

        start = datetime(2026, 11, 26, tzinfo=ZoneInfo("Asia/Seoul"))
        day = timedelta(days=1)
        tick = timedelta(microseconds=1)
        first = start - 6 * day
        tomorrow = start + day
        exam = Exam.objects.create(source_set_id=uuid4(), title="읽기", section="reading", display_order=1)
        attempt = Attempt.objects.create(
            exam=exam, user=staff, title=exam.title, section=exam.section, mode="practice", started_at=first - day,
        )
        attempt.items.create(position=1, source_item_id=uuid4(), correct_answer=1, snapshot={})
        partial = attempt.items.create(
            position=2, source_item_id=uuid4(), correct_answer=2, snapshot={"answerMode": "sentence_order"},
            selected_order=["가", None, None, None], answered_at=start - tick,
        )
        for position, stamp in enumerate([first - tick, first, start, tomorrow - tick, tomorrow], start=3):
            attempt.items.create(
                position=position, source_item_id=uuid4(), correct_answer=1, snapshot={},
                selected_option=1, answered_at=stamp,
            )

        with patch("django.utils.timezone.now", return_value=start + timedelta(minutes=30)):
            response = self.client.get(url)
            week = response.context["response_week"]
            self.assertEqual([entry["date"] for entry in week], [first.date() + n * day for n in range(7)])
            self.assertEqual([entry["count"] for entry in week], [1, 0, 0, 0, 0, 1, 2])
            self.assertContains(response, "<polyline")

            partial.selected_order = ["가", "나", None, None]
            partial.answered_at = start + timedelta(minutes=20)
            partial.save(update_fields=["selected_order", "answered_at"])
            response = self.client.get(url)

        self.assertEqual([entry["count"] for entry in response.context["response_week"]], [1, 0, 0, 0, 0, 0, 3])
        self.assertEqual(response.context["stored_counts"], [{"label": label, "value": 7}])
        self.assertNotContains(response, "인증 시도 제한 기록")


class AdminItemStatsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.viewer = get_user_model().objects.create_user(username="irt-viewer", is_staff=True)
        cls.viewer.user_permissions.add(Permission.objects.get(codename="view_itemstats"))
        cls.exam = Exam.objects.create(
            source_set_id=uuid4(), title="읽기 1회", section="reading", display_order=1,
        )
        cls.other = Exam.objects.create(
            source_set_id=uuid4(), title="듣기 2회", section="listening", exam_format="ibt", display_order=2,
        )
        cls.questions = [
            {"position": i, "source_item_id": uuid4(), "snapshot": {"_itemVersion": "current", "prompt": f"문항 {i}"}}
            for i in range(1, 7)
        ]
        cls.cutoff = datetime(2026, 12, 3, 2, tzinfo=ZoneInfo("Asia/Seoul"))
        cls.fit_time = cls.cutoff - timedelta(days=1)
        cls.scale_id = uuid4()
        fit = {"irt_model": "1PL", "irt_response_count": 12, "irt_calibrated_at": cls.fit_time}
        # The sixth bank item has never had a statistics row.
        for question, fields in zip(cls.questions, [
            {"irt_difficulty": 0, "irt_scale_id": cls.scale_id, "correct_rate": 50, "response_count": 30, **fit},
            {"correct_rate": 0, "response_count": 3},
            {"response_count": 0},
            {"item_version": "previous", "irt_difficulty": 5.25, **fit},
            {"stats_as_of": datetime(1970, 1, 1, tzinfo=timezone.utc), "irt_difficulty": 1.25, **fit},
        ]):
            values = {"item_version": "current", "stats_as_of": cls.cutoff, **fields}
            ItemStats.objects.create(pk=question["source_item_id"], **values)

    def setUp(self):
        self.client.force_login(self.viewer)
        self.url = reverse("admin:item_stats_itemstats_changelist")

    def follow_irt_link(self, page, label, expected_query):
        for href, body in re.findall(r'<a\b[^>]*\bhref="([^"]*)"[^>]*>(.*?)</a>', page.content.decode(), re.S):
            link_text = " ".join(strip_tags(body).split())
            if link_text == label or link_text.startswith(label + " "):
                url = urljoin(self.url, unescape(href))
                expected = f"{self.url}?{urlencode(expected_query)}" if expected_query else self.url
                self.assertURLEqual(url, expected)
                return self.client.get(url)
        self.fail(f"Missing link: {label}")

    @patch("item_stats.admin.load_set")
    def test_combined_filters_scope_bank_reads_and_count_the_selected_coverage(self, load_set):
        seed_only = Exam.objects.create(source_set_id=uuid4(), title="과거 추정값", section="reading", display_order=2)
        Exam.objects.create(source_set_id=uuid4(), title="PBT 듣기", section="listening", display_order=1)
        Exam.objects.create(
            source_set_id=uuid4(), title="IBT 읽기", exam_format="ibt", section="reading", display_order=1,
        )
        forms = {
            self.exam.source_set_id: [self.questions[1]],
            seed_only.source_set_id: [self.questions[4]],
        }
        load_set.side_effect = lambda set_id, section, exam_format: forms[set_id]
        filters = {"format": "pbt", "section": "reading"}
        for coverage, exams in [
            ("responded", [self.exam]), ("calibrated", [seed_only]), ("unknown", [self.exam, seed_only]),
        ]:
            with self.subTest(coverage=coverage):
                load_set.reset_mock()
                page = self.client.get(self.url, {**filters, "coverage": coverage})
                self.assertCountEqual([call.args[0] for call in load_set.call_args_list], forms.keys())
                self.assertCountEqual([row["exam"] for row in page.context["overview"]], exams)
                self.assertEqual(page.context["exam_count"], 2)
                self.assertEqual(page.context["page_obj"].paginator.count, len(exams))

        load_set.side_effect = None
        load_set.return_value = []
        page = self.client.get(self.url, {"format": "paper", "section": "writing"})
        self.assertEqual(page.context["exam_count"], 5)
        self.assertEqual(len(page.context["overview"]), 5)

    @patch("item_stats.admin.load_set")
    def test_overview_pages_only_load_their_own_sets_in_stable_order(self, load_set):
        load_set.return_value = self.questions
        reading = [
            Exam.objects.create(
                source_set_id=uuid4(), title=f"읽기 {number}회", section="reading", display_order=number // 2,
            )
            for number in range(2, 8)
        ]
        reading = sorted([self.exam, *reading], key=lambda exam: (exam.display_order, exam.pk))
        ordered = [self.other, *reading]
        for query, expected_number, exams in [
            ({}, 1, ordered), ({"page": "invalid"}, 1, ordered), ({"page": 2}, 2, ordered),
            ({"page": 999}, 2, ordered), ({"format": "pbt", "section": "reading", "page": 2}, 2, reading),
        ]:
            with self.subTest(query=query):
                load_set.reset_mock()
                page = self.client.get(self.url, query)
                self.assertEqual(page.context["exam_count"], len(exams))
                self.assertEqual(page.context["page_obj"].number, expected_number)
                expected = exams[(expected_number - 1) * 5:expected_number * 5]
                self.assertEqual([row["exam"] for row in page.context["overview"]], expected)
                self.assertEqual([call.args[0] for call in load_set.call_args_list],
                                 [exam.source_set_id for exam in expected])

    @patch("item_stats.admin.load_set")
    def test_filtered_page_links_preserve_detail_position_and_reset_on_filter_change(self, load_set):
        calibrated = [
            Exam.objects.create(
                source_set_id=uuid4(), title=f"읽기 {number}회", section="reading", display_order=number,
            )
            for number in range(2, 8)
        ]
        last_exam = calibrated[-1]
        load_set.side_effect = lambda set_id, section, exam_format: (
            [self.questions[1]] if set_id == self.exam.source_set_id else self.questions
        )
        filters = {"format": "pbt", "section": "reading", "coverage": "calibrated"}
        start = self.client.get(self.url, {"unused": "irrelevant"})
        paper = self.follow_irt_link(start, "PBT", {"format": "pbt"})
        reading = self.follow_irt_link(paper, "읽기", {"format": "pbt", "section": "reading"})
        overview = self.follow_irt_link(reading, "IRT 난이도가 있는 시험지", filters)
        self.assertEqual(overview.context["exam_count"], 7)
        self.assertEqual(overview.context["page_obj"].paginator.count, 6)
        self.assertEqual(len(overview.context["overview"]), 5)
        self.assertRegex(" ".join(strip_tags(overview.content.decode()).split()), r"IRT 난이도가 있는 시험지\s*6개")
        page_two = {**filters, "page": 2}
        second = self.follow_irt_link(overview, "다음", page_two)
        self.assertEqual([row["exam"] for row in second.context["overview"]], [last_exam])
        previous = self.follow_irt_link(second, "이전", {**filters, "page": 1})
        self.assertEqual(previous.context["page_obj"].number, 1)
        detail_query = {**page_two, "exam": str(last_exam.pk)}
        detail = self.follow_irt_link(second, last_exam.title, detail_query)
        filtered_detail = self.follow_irt_link(detail, "미추정", {**detail_query, "status": "unestimated"})
        self.assertEqual([row["position"] for row in filtered_detail.context["rows"]], [2])
        returned = self.follow_irt_link(filtered_detail, "← 시험지 전체 현황", page_two)
        self.assertEqual([row["exam"] for row in returned.context["overview"]], [last_exam])
        for label, changed in [("응답이 있는 시험지", {"coverage": "responded"}),
                               ("IBT", {"format": "ibt"}), ("듣기", {"section": "listening"})]:
            with self.subTest(filter=label):
                reset = self.follow_irt_link(returned, label, {**filters, **changed})
                self.assertEqual(reset.context["page_obj"].number, 1)

    @patch("item_stats.admin.load_set")
    def test_empty_filtered_overview_can_reset_to_all_exams(self, load_set):
        load_set.return_value = [self.questions[1]]
        page = self.client.get(self.url, {"format": "ibt", "section": "listening", "coverage": "calibrated"})
        load_set.assert_called_once_with(self.other.source_set_id, self.other.section, self.other.exam_format)
        self.assertFalse(page.context["overview"])
        self.assertEqual(page.context["exam_count"], 1)
        self.assertEqual(page.context["page_obj"].paginator.count, 0)
        reset_page = self.follow_irt_link(page, "필터 초기화", {})
        self.assertCountEqual([row["exam"] for row in reset_page.context["overview"]], [self.exam, self.other])

    @patch("item_stats.admin.load_set")
    def test_overview_counts_current_items_once_and_links_to_matching_detail(self, load_set):
        live_zero, seed_only, unavailable = [
            Exam.objects.create(source_set_id=uuid4(), title=title, section="reading", display_order=index)
            for index, title in enumerate(["집계된 무응답", "과거 추정만 있음", "원본 미확인"], start=3)
        ]
        forms = {
            self.exam.source_set_id: self.questions[:2],
            self.other.source_set_id: [self.questions[3], self.questions[5]],  # previous version or missing
            live_zero.source_set_id: [self.questions[2]],
            seed_only.source_set_id: [self.questions[4]],
        }

        def load_form(set_id, section, exam_format):
            if set_id == unavailable.source_set_id:
                raise BankNotReady("set_unavailable")
            return forms[set_id]

        load_set.side_effect = load_form
        with CaptureQueriesContext(connection) as queries:
            page = self.client.get(self.url)
        self.assertEqual(sum('from "item_stats"' in query["sql"].lower() for query in queries), 1)
        self.assertEqual(load_set.call_count, 5)
        context = page.context
        self.assertEqual(context["exam_count"], 5)
        self.assertNotContains(page, "척도 ID")
        self.assertNotContains(page, str(self.scale_id))
        text = " ".join(strip_tags(page.content.decode()).split())
        self.assertNotRegex(text, r"(?:응답이 있는 시험지|IRT 난이도가 있는 시험지)\s*\d+개")
        overview = context["overview"]
        self.assertEqual([row["exam"] for row in overview], [self.other, self.exam, live_zero, seed_only, unavailable])
        by_exam = {row["exam"]: row for row in overview}
        self.assertTrue(by_exam[unavailable]["bank_unavailable"])
        self.assertContains(page, "확인 불가")
        self.assertContains(page, "집계 전")
        for exam, total, responded, calibrated, live, stats in [
            (self.exam, 2, 2, 1, True, True),
            (self.other, 2, 0, 1, True, True),
            (live_zero, 1, 0, 0, True, True),
            (seed_only, 1, 0, 1, False, True),
        ]:
            with self.subTest(exam=exam.title):
                row = by_exam[exam]
                self.assertFalse(row["bank_unavailable"])
                self.assertEqual((row["total_count"], row["responded_count"], row["calibrated_count"]),
                                 (total, responded, calibrated))
                self.assertEqual((row["has_live_stats"], row["has_stats"]), (live, stats))
                self.assertContains(page, f'href="?exam={exam.pk}"')
        self.assertNotRegex(page.content.decode(), r'<select\b[^>]*\bname="exam"')
        self.assertNotRegex(page.content.decode(), r'<select\b[^>]*\bname="status"')
        load_set.reset_mock()
        detail = self.client.get(self.url, {"exam": self.exam.pk})
        load_set.assert_called_once_with(self.exam.source_set_id, self.exam.section, self.exam.exam_format)
        summary = by_exam[self.exam]
        self.assertEqual(detail.context["total_count"], summary["total_count"])
        self.assertEqual(detail.context["responded_count"], summary["responded_count"])
        self.assertEqual(detail.context["calibrated_count"], summary["calibrated_count"])

    @patch("item_stats.admin.load_set")
    def test_lists_stats_by_item_id_in_one_query_and_preserves_zero_values(self, load_set):
        load_set.return_value = self.questions
        with CaptureQueriesContext(connection) as queries:
            page = self.client.get(self.url, {"exam": self.exam.pk})
        load_set.assert_called_once_with(self.exam.source_set_id, self.exam.section, self.exam.exam_format)
        self.assertEqual(sum('from "item_stats"' in query["sql"].lower() for query in queries), 1)
        rows = page.context["rows"]
        self.assertEqual([(row["position"], row["status_label"]) for row in rows], [
            (1, "추정값 있음"), (2, "미추정"), (3, "응답 없음"), (4, "추정값 있음"),
            (5, "추정값 있음"), (6, "미집계"),
        ])
        self.assertEqual(rows[0]["stats"]["irtDifficulty"], 0)
        self.assertEqual(rows[0]["stats"]["irtScaleId"], str(self.scale_id))
        self.assertEqual(rows[0]["stats"]["irtResponseCount"], 12)
        self.assertEqual(rows[0]["stats"]["responseCount"], 30)
        self.assertEqual(rows[0]["calibrated_at"], self.fit_time)
        self.assertEqual(rows[0]["live_as_of"], self.cutoff)
        self.assertEqual(rows[1]["stats"]["correctRate"], 0)
        self.assertEqual(rows[3]["stats"]["irtDifficulty"], 5.25)
        self.assertIsNone(rows[5]["stats"])
        self.assertIsNone(rows[4]["live_as_of"])
        self.assertContains(page, "<td>0.00</td>", html=True)
        self.assertContains(page, "척도 ID가 같은 문항끼리만")
        self.assertContains(page, f"<summary><code>{str(self.scale_id)[:8]}…</code></summary>", html=True)
        self.assertContains(page, f"<code>{self.scale_id}</code>", html=True)
        self.assertContains(page, '<td class="irt-scale">이전 값 · 척도 미상</td>', count=2, html=True)
        self.assertContains(page, '<td class="irt-scale">—</td>', count=3, html=True)
        self.assertContains(page, "<td>0%</td>", html=True)
        self.assertContains(page, "2026-12-03 02:00")
        self.assertContains(page, "2026-12-02 02:00")
        self.assertContains(page, "집계 전")
        self.assertNotContains(page, "1970-01-01")
        self.assertContains(page, "5.25")
        self.assertContains(page, '<td class="irt-state irt-state-calibrated">추정값 있음</td>', count=3, html=True)
        self.assertContains(page, '<td class="irt-state irt-state-no_responses">응답 없음</td>', html=True)
        self.assertContains(page, '<td class="irt-state irt-state-pending">미집계</td>', html=True)

    @patch("item_stats.admin.load_set")
    def test_unestimated_reasons_keep_one_filter_and_preserve_totals(self, load_set):
        cases = [
            (13, 100, "extreme", "전원 정답"),
            (22, 100, "extreme", "전원 정답"),
            (3, 0, "extreme", "전원 오답"),
            (9, 55.56, "unestimated", "응답 부족"),
            (10, 80, "unestimated", "기타 추정 조건 미충족"),
            (20_000, 100, "unestimated", "기타 추정 조건 미충족"),
            (20_001, 0, "unestimated", "기타 추정 조건 미충족"),
        ]
        questions = [self.questions[0]]
        for position, (count, rate, _, _) in enumerate(cases, start=2):
            item = ItemStats.objects.create(
                pk=uuid4(), item_version="current", stats_as_of=self.cutoff, response_count=count, correct_rate=rate,
            )
            questions.append({"position": position, "source_item_id": item.pk})
        load_set.return_value = questions

        page = self.client.get(self.url, {"exam": self.exam.pk, "status": "unestimated"})
        self.assertEqual(page.context["responded_count"], len(questions))
        self.assertEqual(page.context["calibrated_count"], 1)
        self.assertEqual(page.context["total_count"], len(questions))
        rows = page.context["rows"]
        self.assertEqual([(row["status_class"], row["reason"]) for row in rows],
                         [(style, reason) for _, _, style, reason in cases])
        for _, _, style, reason in cases:
            self.assertContains(page, f'<td class="irt-state irt-state-{style}">미추정 ({reason})</td>', html=True)

    @patch("item_stats.admin.load_set")
    def test_status_filter_preserves_exam_totals_and_loads_only_the_selected_set(self, load_set):
        load_set.return_value = self.questions
        for status, expected in [
            ("calibrated", [1, 4, 5]), ("unestimated", [2]), ("no_responses", [3]), ("pending", [6]),
        ]:
            with self.subTest(status=status):
                page = self.client.get(self.url, {"exam": self.exam.pk, "status": status})
                self.assertEqual([row["position"] for row in page.context["rows"]], expected)
                self.assertEqual((page.context["calibrated_count"], page.context["total_count"]), (3, 6))
        load_set.reset_mock()
        load_set.side_effect = BankNotReady("set_unavailable")
        page = self.client.get(self.url, {"exam": self.other.pk})
        load_set.assert_called_once_with(self.other.source_set_id, self.other.section, self.other.exam_format)
        self.assertTrue(page.context["bank_unavailable"])
        self.assertFalse(page.context["rows"])

    def test_requires_view_permission_and_exposes_no_write_endpoints(self):
        staff = get_user_model().objects.create_user(username="irt-no-view", is_staff=True)
        staff.user_permissions.add(Permission.objects.get(codename="change_itemstats"))
        self.client.force_login(staff)
        with patch("item_stats.admin.load_set") as load_set:
            self.assertEqual(self.client.get(self.url, {"exam": self.exam.pk}).status_code, 403)
            load_set.assert_not_called()
        self.client.force_login(get_user_model().objects.create_superuser(username="irt-admin"))
        with patch("item_stats.admin.load_set", return_value=[]):
            self.assertEqual(self.client.head(self.url).status_code, 200)
        self.assertEqual(self.client.post(self.url, {"action": "delete_selected"}).status_code, 405)
        for action, args in [("add", []), ("change", [self.questions[0]["source_item_id"]]),
                             ("delete", [self.questions[0]["source_item_id"]])]:
            with self.subTest(action=action), self.assertRaises(NoReverseMatch):
                reverse(f"admin:item_stats_itemstats_{action}", args=args)


class AdminAttemptItemTests(TestCase):
    def test_list_and_detail_identify_the_respondent_from_the_current_member_account(self):
        users = get_user_model().objects
        viewer = users.create_user(username="item-viewer", is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename="view_attemptitem"))
        self.client.force_login(viewer)
        member = users.create_user(username="respondent", email="previous@example.invalid")
        no_email = users.create_user(username="respondent-without-email")
        current_email = "current@example.invalid"
        recipient = "delivery-only@example.invalid"
        exam = Exam.objects.create(source_set_id=uuid4(), title="읽기", section="reading", display_order=1)
        now = datetime.now(timezone.utc)
        cases = []
        for user, expected in [(member, current_email), (no_email, "이메일 미등록"), (None, "비회원")]:
            attempt = Attempt.objects.create(
                exam=exam, user=user, guest_id=uuid4() if user is None else None, title=exam.title,
                section=exam.section, mode="practice", status="submitted", started_at=now, submitted_at=now,
            )
            item = attempt.items.create(position=1, source_item_id=uuid4(), correct_answer=1, snapshot={})
            if user is None:
                ExamAttemptFeedback.objects.create(
                    attempt=attempt, email=recipient, rating=5, language="ko", nationality_code="KR",
                    birth_year=2000, topik_reasons=[], target_topik_level=3,
                    survey_completed_at=now, privacy_consented_at=now,
                )
            cases.append((item, expected))
        users.filter(pk=member.pk).update(email=current_email)

        listing = self.client.get(reverse("admin:pbt_attemptitem_changelist"))
        self.assertContains(listing, "응답자 이메일")
        self.assertNotContains(listing, member.email)
        self.assertNotContains(listing, recipient)
        for item, expected in cases:
            with self.subTest(expected=expected):
                self.assertContains(listing, expected)
                detail = self.client.get(reverse("admin:pbt_attemptitem_change", args=[item.pk]))
                self.assertContains(detail, "응답자 이메일")
                self.assertContains(detail, expected)
                self.assertNotContains(detail, recipient)

    def test_list_shows_responses_supports_search_and_filter_and_denies_writes(self):
        staff = get_user_model().objects.create_superuser(username="item-admin")
        self.client.force_login(staff)
        attempts = []
        for exam_format, title in [("pbt", "종이 시험"), ("ibt", "컴퓨터 시험")]:
            exam = Exam.objects.create(
                source_set_id=uuid4(), exam_format=exam_format, title=title, section="reading", display_order=1,
            )
            attempts.append(Attempt.objects.create(
                exam=exam, exam_format=exam_format, user=staff, title=title, section="reading",
                mode="practice", started_at=datetime.now(timezone.utc),
            ))
        paper, computer = attempts
        answered = paper.items.create(position=1, source_item_id=uuid4(), correct_answer=1,
                                      selected_option=2, answered_at=paper.started_at, snapshot={})
        partial = paper.items.create(position=2, source_item_id=uuid4(), correct_answer=1,
                                     selected_order=["가", None, "다", None], answered_at=paper.started_at,
                                     snapshot={"answerMode": "sentence_order"})
        unanswered = computer.items.create(position=1, source_item_id=uuid4(), correct_answer=1, snapshot={})

        listing = reverse("admin:pbt_attemptitem_changelist")
        page = self.client.get(listing)
        self.assertContains(page, "2번")
        self.assertContains(page, "가 → — → 다 → —")
        self.assertContains(page, "미응답")
        self.assertCountEqual(page.context["cl"].result_list, [answered, partial, unanswered])
        search = self.client.get(listing, {"q": "컴퓨터"})
        self.assertCountEqual(search.context["cl"].result_list, [unanswered])
        filtered = self.client.get(listing, {"attempt__exam_format__exact": "pbt"})
        self.assertCountEqual(filtered.context["cl"].result_list, [answered, partial])

        for endpoint, args in [("add", []), ("change", [answered.pk]), ("delete", [answered.pk])]:
            with self.subTest(endpoint=endpoint):
                url = reverse(f"admin:pbt_attemptitem_{endpoint}", args=args)
                self.assertEqual(self.client.post(url, {"selected_option": 3, "post": "yes"}).status_code, 403)
