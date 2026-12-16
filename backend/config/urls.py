from django.contrib import admin
from django.http import HttpResponse
from django.urls import include, path
from django.views.decorators.http import require_safe

from accounts import payments
from pbt import placement

from surveys import views
from config.health import health
from question_bank import writing
from writing import views as evaluation_views


@require_safe
def robots_txt(request):
    return HttpResponse("User-agent: *\nDisallow: /api/auth/\n", content_type="text/plain")


urlpatterns = [
    path("robots.txt", robots_txt, name="robots-txt"),
    path("admin/", admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/csrf/", views.csrf_token, name="survey-csrf"),
    path("api/auth/", include("accounts.urls")),
    path("api/level-test/start/", placement.start),
    path("api/level-test/answers/", placement.answer),
    path("api/me/reading-ability/", placement.my_reading_ability),
    path("api/me/abilities/", placement.my_abilities),
    path("api/pbt/", include("pbt.urls")),
    path("api/vocabulary/", include("vocabulary.urls")),
    path("api/writing/sets/", writing.sets),
    path("api/writing/sets/<uuid:set_id>/", writing.detail),
    path("api/writing/", include("writing.urls")),
    path("api/credits/", evaluation_views.credits),
    path("api/credits/transactions/", evaluation_views.transactions),
    path("api/credits/price/", payments.purchase_price),
    path("api/plans/", payments.plans),
    path("api/subscriptions/me/", payments.my_subscription),
    path("api/subscriptions/me/plan-change/", payments.change_subscription_plan),
    path("api/plans/purchases/", payments.create_purchase, {"plan": True}),
    path("api/credits/billing-portal/", payments.billing_portal),
    path("api/credits/purchases/", payments.credit_purchases),
    path("api/credits/purchases/<uuid:purchase_id>/refund/", payments.refund_purchase),
    path("api/credits/purchases/<uuid:purchase_id>/", payments.purchase_status),
    path("api/payments/stripe/webhook/", payments.stripe_webhook),
    path("api/ibt/", include("pbt.urls"), {"exam_format": "ibt"}),
    path("api/survey-responses/", views.create_response, name="survey-create"),
]
