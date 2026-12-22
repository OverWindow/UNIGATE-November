import json
import logging
from functools import wraps
from uuid import uuid4

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django import forms
from django.core.exceptions import RequestDataTooBig, ValidationError
from django.db import DatabaseError, IntegrityError, transaction
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.middleware.csrf import get_token
from django.utils.cache import patch_vary_headers
from django.views.csrf import csrf_failure as default_csrf_failure
from django.views.decorators.cache import never_cache
from django.views.decorators.debug import sensitive_post_parameters, sensitive_variables
from django.views.decorators.http import require_GET, require_POST

from config.topiq_languages import LANGUAGES
from surveys.learner import CATALOG, validate_survey
from surveys.models import SignupSurveyResponse

from .forms import LoginForm, SignupForm, normalize_email, users_for_email
from .google_identity import pending_flow
from .models import GoogleIdentity
from .plans import current_plan_end
from .credits import welcome
from .rate_limits import RateLimitUnavailable, check_limit, clear_login_failures, login_rate_limit_lock, record_attempt, request_subject
from .email_delivery import EmailDeliveryError, send_verification_email
from .email_verification import make_verification_token, read_verification_token


logger = logging.getLogger(__name__)
EMAIL_INDEX = "auth_user_email_ci_unique"


def api_response(data=None, status=200):
    response = HttpResponse(status=204) if status == 204 else JsonResponse(data, status=status)
    response["Cache-Control"] = "private, no-store"
    patch_vary_headers(response, ("Cookie",))
    return response


def csrf_failure(request, reason=""):
    if request.path.startswith(("/api/auth/", "/api/pbt/", "/api/ibt/", "/api/level-test/", "/api/writing/",
                                "/api/credits/", "/api/plans/", "/api/subscriptions/")):
        return api_response({"error": "csrf_failed"}, status=403)
    return default_csrf_failure(request, reason=reason)


def read_payload(request, allowed_fields, *, object_fields=(), integer_fields=()):
    if request.content_type != "application/json":
        return None, api_response({"error": "unsupported_media_type"}, status=415)
    try:
        if len(request.body) > 16_384:
            return None, api_response({"error": "payload_too_large"}, status=413)
        data = json.loads(request.body)
    except RequestDataTooBig:
        return None, api_response({"error": "payload_too_large"}, status=413)
    except (ValueError, UnicodeDecodeError):
        return None, api_response({"error": "invalid_json"}, status=400)
    if not isinstance(data, dict) or set(data) - allowed_fields:
        return None, api_response({"error": "invalid_json"}, status=400)
    field_types = dict.fromkeys(object_fields, dict) | dict.fromkeys(integer_fields, int)
    if any(type(value) is not field_types.get(key, str) for key, value in data.items()):
        return None, api_response({"error": "invalid_json"}, status=400)
    return data, None


def form_error(form):
    fields = {field: [error.code for error in errors]
              for field, errors in form.errors.as_data().items()}
    return api_response({"error": "validation_error", "fields": fields}, status=400)


def limited_response(seconds):
    response = api_response({"error": "rate_limited"}, status=429)
    response["Retry-After"] = str(seconds)
    return response


def rate_limit_errors(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        try:
            return view(request, *args, **kwargs)
        except RateLimitUnavailable:
            response = api_response({"error": "server_error"}, status=503)
            response["Retry-After"] = "5"
            return response
    return wrapped


def user_data(user):
    demo = getattr(user, "demo_access", None)
    return {"id": user.pk, "email": user.email, "hasUsablePassword": user.has_usable_password(),
            "isDemo": demo is not None, "plusEndsAt": demo.expires_at if demo else current_plan_end(user.pk),
            "nickname": user.first_name or user.get_username()}


@never_cache
@require_POST
@rate_limit_errors
@sensitive_post_parameters("password", "password_confirm", "verification_token")
@sensitive_variables()
def signup(request):
    if request.user.is_authenticated:
        return api_response({"error": "already_authenticated"}, status=409)
    data, error = read_payload(request, {"email", "nickname", "password", "password_confirm", "verification_token", "language", "survey"}, object_fields={"survey"})
    if error is not None:
        return error
    email = normalize_email(data.get("email", ""))
    wait = record_attempt("signup", email, limit=5, window=600)
    if wait:
        return limited_response(wait)
    form = SignupForm(data)
    if not form.is_valid():
        return form_error(form)
    return complete_signup(request, data, email=form.cleaned_data["email"], nickname=form.cleaned_data["nickname"],
                           password=form.cleaned_data["password"])


@sensitive_variables()
def complete_signup(request, data, *, email, nickname, password=None, google_sub=None):
    if data.get("language") not in LANGUAGES:
        return api_response({"error": "validation_error", "fields": {"language": ["invalid"]}}, status=400)
    try:
        survey = validate_survey(data.get("survey"), consent_version=CATALOG["signupConsentVersion"],
                                 survey_version=CATALOG["signupVersion"])
    except ValidationError as exc:
        return api_response({"error": "validation_error", "fields": exc.message_dict}, status=400)
    try:
        with transaction.atomic():
            user = get_user_model().objects.create_user(
                username=f"u_{uuid4().hex}", email=email,
                first_name=nickname, password=password,
                is_staff=False, is_superuser=False, is_active=True,
            )
            if google_sub is not None:
                GoogleIdentity.objects.create(user=user, google_sub=google_sub)
            SignupSurveyResponse.objects.create(user=user, language=data["language"], **survey)
            welcome(user.pk)
            clear_login_failures(user.email)
    except IntegrityError as exc:
        if google_sub is not None and (GoogleIdentity.objects.filter(google_sub=google_sub).exists()
                                       or users_for_email(email).exists()):
            return api_response({"error": "google_conflict"}, status=409)
        if getattr(getattr(exc.__cause__, "diag", None), "constraint_name", None) == EMAIL_INDEX:
            return api_response({"error": "validation_error", "fields": {"email": ["email_unavailable"]}}, status=400)
        # Avoid database exception details, which can contain submitted email addresses.
        logger.error("Account creation failed (%s).", type(exc).__name__)
        return api_response({"error": "server_error"}, status=500)
    except DatabaseError as exc:
        logger.error("Account creation failed (%s).", type(exc).__name__)
        return api_response({"error": "server_error"}, status=503)
    return login_response(request, user, status=201)


def login_response(request, user, *, status=200):
    demo = getattr(user, "demo_access", None)
    if demo and demo.expires_at <= timezone.now():
        return api_response({"error": "invalid_credentials"}, status=401)
    request.session.pop("google_pending", None)
    request.session.pop("google_challenge", None)
    login(request, user, backend=getattr(user, "backend", "django.contrib.auth.backends.ModelBackend"))
    return api_response({"user": user_data(user), "csrfToken": get_token(request)}, status=status)


@never_cache
@require_POST
@rate_limit_errors
@sensitive_post_parameters("password")
@sensitive_variables()
def login_view(request):
    data, error = read_payload(request, {"email", "password"})
    if error is not None:
        return error
    form = LoginForm(data)
    if not form.is_valid():
        return form_error(form)
    email = form.cleaned_data["email"]
    user, error = check_password_login(request, email, form.cleaned_data["password"])
    return error if error is not None else login_response(request, user)


@sensitive_variables()
def check_password_login(request, email, password, *, target_id=None):
    with login_rate_limit_lock(email):
        wait = check_limit("login", email, limit=5)
        if wait:
            return None, limited_response(wait)
        candidates = users_for_email(email)
        if target_id is not None:
            candidates = candidates.select_for_update().filter(pk=target_id)
        candidate = candidates.first()
        if candidate is None:
            # Match Django's nonexistent-user password hashing cost.
            get_user_model()().set_password(password)
            user = None
        else:
            user = authenticate(request, username=candidate.get_username(), password=password)
        if user is None:
            wait = record_attempt("login", email, limit=5, window=300)
            return None, limited_response(wait) if wait else api_response({"error": "invalid_credentials"}, status=401)
        clear_login_failures(email)
    return user, None


@never_cache
@require_POST
def logout_view(request):
    logout(request)
    return api_response(status=204)


@never_cache
@require_GET
def me(request):
    environment = {"isTestEnvironment": True} if settings.DJANGO_ENV == "test" else {}
    if not request.user.is_authenticated:
        return api_response({"error": "authentication_required", **environment}, status=401)
    return api_response({"user": user_data(request.user), **environment})


@never_cache
@require_POST
@rate_limit_errors
@sensitive_variables()
def send_email_verification(request):
    if request.user.is_authenticated:
        return api_response({"error": "already_authenticated"}, status=409)
    data, error = read_payload(request, {"email", "language", "next", "google_flow"})
    if error is not None:
        return error
    try:
        email = normalize_email(forms.EmailField(max_length=254).clean(data.get("email", "")))
    except ValidationError as exc:
        return api_response({"error": "validation_error", "fields": {"email": [item.code for item in exc.error_list]}}, status=400)
    language = data.get("language", "ko")
    flow = data.get("google_flow", "")
    if flow:
        pending = pending_flow(request, flow, "signup")
        if not pending or pending["email"] != email:
            return api_response({"error": "google_restart"}, status=409)
    if language not in LANGUAGES:
        return api_response({"error": "validation_error", "fields": {"language": ["invalid"]}}, status=400)
    for action, key, limit, window in (
        ("email-send-subject", request_subject(request), 100, 3600),
        ("email-resend", email, 1, 60),
        ("email-send", email, 5, 600),
    ):
        wait = record_attempt(action, key, limit, window)
        if wait:
            return limited_response(wait)
    if users_for_email(email).exists():
        return api_response({"error": "validation_error", "fields": {"email": ["email_unavailable"]}}, status=400)
    token = make_verification_token(email, language, data.get("next", "/"), google_flow=flow)
    try:
        send_verification_email(email, token, language)
    except EmailDeliveryError:
        return api_response({"error": "email_delivery_unavailable"}, status=503)
    return api_response({"status": "verification_sent", "retryAfter": 60}, status=202)


@never_cache
@require_POST
@sensitive_post_parameters("token")
@sensitive_variables()
def verify_email(request):
    data, error = read_payload(request, {"token"})
    if error is not None:
        return error
    token = data.get("token", "")
    if not token or len(token) > 4096:
        return api_response({"error": "email_verification_invalid"}, status=400)
    try:
        verified = read_verification_token(token)
    except ValidationError as exc:
        return api_response({"error": exc.code}, status=400)
    result = {"email": verified["email"], "language": verified["language"],
              "next": verified["next"], "expiresAt": verified["expires_at"]}
    if flow := verified.get("google_flow"):
        pending = pending_flow(request, flow, "signup")
        if not pending or pending["email"] != verified["email"]:
            return api_response({"error": "google_restart"}, status=409)
        result.update(googleFlow=flow, expiresAt=min(result["expiresAt"], pending["expires_at"]))
    return api_response(result)
