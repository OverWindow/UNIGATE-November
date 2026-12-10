from django.test import SimpleTestCase
from django.urls import resolve


class RetainedRoutesTests(SimpleTestCase):
    def test_survey_and_operational_routes_remain(self):
        for path in ("/api/csrf/", "/api/survey-responses/", "/api/health/", "/admin/"):
            with self.subTest(path=path):
                self.assertIsNotNone(resolve(path))

    def test_shared_topiq_authentication_routes_remain(self):
        for path in ("/api/auth/signup/", "/api/auth/login/", "/api/auth/logout/",
                     "/api/auth/me/", "/api/auth/email/send/", "/api/auth/email/verify/"):
            with self.subTest(path=path):
                self.assertIsNotNone(resolve(path))


class AdminCrawlerTests(SimpleTestCase):
    def test_admin_paths_reject_meta_crawler_before_redirect_or_login(self):
        agent = "Mozilla/5.0 (compatible; meta-externalagent/1.1)"
        for path in ("/admin", "/admin/", "/admin/login/?next=/admin/", "/admin/auth/user/"):
            with self.subTest(path=path):
                response = self.client.get(path, headers={"User-Agent": agent}, secure=True)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response["Cache-Control"], "private, no-store")
                self.assertFalse(response.cookies)
        response = self.client.post("/admin/login/", headers={"User-Agent": "Meta-ExternalAgent"}, secure=True)
        self.assertEqual(response.status_code, 403)

    def test_other_agents_and_public_paths_keep_their_normal_responses(self):
        for agent in ("Mozilla/5.0", "other-meta-externalagent/1.1"):
            with self.subTest(agent=agent):
                response = self.client.get("/admin/", headers={"User-Agent": agent}, secure=True)
                self.assertRedirects(response, "/admin/login/?next=/admin/", fetch_redirect_response=False)
        response = self.client.get("/robots.txt", headers={"User-Agent": "Meta-ExternalAgent"}, secure=True)
        self.assertEqual(response.status_code, 200)
