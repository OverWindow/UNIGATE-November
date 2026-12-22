from django.conf import settings
from django.contrib.auth import logout
from django.utils import timezone
from django.utils.deprecation import MiddlewareMixin

from .views import api_response


RESTRICTED_PATHS = (
    "/api/plans/", "/api/subscriptions/", "/api/auth/password/", "/api/auth/google/",
    "/api/credits/price/", "/api/credits/purchases/", "/api/credits/billing-portal/",
)


class AccountAccessMiddleware(MiddlewareMixin):
    def process_view(self, request, view_func, view_args, view_kwargs):
        path = request.path_info
        if settings.DJANGO_ENV == "test":
            # Keep the disabled Google sign-in response without creating a challenge.
            if path == "/api/auth/google/start/" and request.method == "POST":
                return api_response({"enabled": False})
            if path.startswith(RESTRICTED_PATHS) or path in {"/api/auth/email/send/", "/api/payments/stripe/webhook/"}:
                return api_response({"error": "test_restricted"}, status=403)

        if not path.startswith("/api/") or path in {
            "/api/health/", "/api/csrf/", "/api/survey-responses/", "/api/payments/stripe/webhook/",
        }:
            return None

        # Read the current deadline on each request, including sessions opened before an edit.
        demo = getattr(request.user, "demo_access", None)
        if demo is None:
            return None
        if demo.expires_at <= timezone.now():
            logout(request)
            if path not in {"/api/auth/login/", "/api/auth/logout/", "/api/auth/me/"}:
                return api_response({"error": "authentication_required"}, status=401)
        elif path.startswith(RESTRICTED_PATHS):
            return api_response({"error": "demo_restricted"}, status=403)
        return None
