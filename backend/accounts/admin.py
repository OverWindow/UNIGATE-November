import uuid
from zoneinfo import ZoneInfo

from django import forms
from django.contrib import admin, messages
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import GroupAdmin as DjangoGroupAdmin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.contrib.auth.hashers import check_password
from django.contrib.auth.models import Group, User
from django.contrib.auth.password_validation import validate_password
from django.core import signing
from django.core.exceptions import PermissionDenied
from django.db import DatabaseError, transaction
from django.db.models import OuterRef, Prefetch, Subquery
from django.db.models.functions import Coalesce
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.debug import sensitive_post_parameters, sensitive_variables
from unfold.admin import ModelAdmin
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm
from unfold.widgets import (
    UnfoldAdminEmailInputWidget, UnfoldAdminIntegerFieldWidget, UnfoldAdminPasswordWidget,
    UnfoldAdminTextInputWidget, UnfoldBooleanSwitchWidget,
)

from .credits import CreditError, grant
from .forms import normalize_email, users_for_email
from .models import CreditAccount, CreditTransaction, DemoAccess
from .plans import active_plans, active_trials, extend_plan_end, paid_plans


admin.site.unregister([User, Group])


@admin.register(User)
class UserAdmin(DjangoUserAdmin, ModelAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm
    change_user_password_template = "admin/accounts/user_change_password.html"

    def has_change_permission(self, request, obj=None):
        # Demo reactivation must go through the demo form and invalidate old sessions.
        return super().has_change_permission(request, obj) and (obj is None or not hasattr(obj, "demo_access"))


@admin.register(Group)
class GroupAdmin(DjangoGroupAdmin, ModelAdmin):
    pass


class DemoAccessForm(forms.ModelForm):
    email = forms.EmailField(label="로그인 이메일", max_length=254, widget=UnfoldAdminEmailInputWidget)
    is_active = forms.BooleanField(
        label="계정 활성화", required=False, widget=UnfoldBooleanSwitchWidget,
        help_text="해제하면 만료 일시와 관계없이 이용이 중지됩니다.",
    )
    password1 = forms.CharField(label="임시 비밀번호", strip=False, max_length=4096,
                                widget=UnfoldAdminPasswordWidget({"autocomplete": "new-password"}))
    password2 = forms.CharField(label="임시 비밀번호 확인", strip=False, max_length=4096,
                                widget=UnfoldAdminPasswordWidget({"autocomplete": "new-password"}))

    class Meta:
        model = DemoAccess
        fields = ["label", "expires_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance.pk:
            self.fields.pop("email")
            self.initial["is_active"] = self.instance.user.is_active
            self.fields["password1"].required = self.fields["password2"].required = False
            self.fields["password1"].help_text = "기존 비밀번호를 유지하려면 비워 두세요. 정지·만료 후 재개하려면 새 비밀번호가 필요합니다."
        else:
            self.fields.pop("is_active")
            self.fields["email"].help_text = "새 계정에만 발급할 수 있습니다. 최초 발급 시 500크레딧이 지급됩니다."

    def clean_email(self):
        email = normalize_email(self.cleaned_data["email"])
        if users_for_email(email).exists():
            raise forms.ValidationError("이미 사용 중인 이메일입니다.")
        return email

    @sensitive_variables()
    def clean(self):
        data = super().clean()
        now = timezone.now()
        end = data.get("expires_at")
        password, confirmation = data.get("password1"), data.get("password2")
        if self.instance.pk:
            user = self.instance.user
            restarting = not user.is_active or self.instance.expires_at <= now
            if restarting and data.get("is_active") and end and end > now and not password:
                self.add_error("password1", "이용을 재개하려면 새 임시 비밀번호를 설정해 주세요.")
        else:
            user = User(email=data.get("email", ""), first_name="TOPIQ")
            if end and end <= now:
                self.add_error("expires_at", "발급 시에는 미래의 만료 일시를 지정해 주세요.")
        if password != confirmation:
            self.add_error("password2", "임시 비밀번호가 일치하지 않습니다.")
        elif password:
            try:
                validate_password(password, user=user)
                if user.pk and check_password(password, user.password):
                    self.add_error("password1", "이전과 다른 비밀번호를 입력해 주세요.")
            except forms.ValidationError as exc:
                self.add_error("password1", exc)
        return data


@admin.register(DemoAccess)
class DemoAccessAdmin(ModelAdmin):
    form = DemoAccessForm
    list_display = ["login_email", "label", "state", "expires_at", "created_at"]
    readonly_fields = ["login_email", "state", "created_at"]
    ordering = ["-created_at"]

    def get_queryset(self, request):
        rows = super().get_queryset(request).select_related("user")
        if request.method == "POST" and transaction.get_connection().in_atomic_block:
            return rows.select_for_update()
        return rows

    def get_fields(self, request, obj=None):
        if obj is None:
            return ["email", "label", "expires_at", "password1", "password2"]
        fields = ["login_email", "label", "created_at", "state", "expires_at"]
        if self.has_change_permission(request, obj):
            fields += ["is_active", "password1", "password2"]
        return fields

    def has_add_permission(self, request):
        return super().has_add_permission(request) and request.user.has_perms(
            ["auth.add_user", "accounts.add_credittransaction"],
        )

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(description="로그인 이메일", ordering="user__email")
    def login_email(self, obj):
        return obj.user.email

    @admin.display(description="상태")
    def state(self, obj):
        if not obj.user.is_active:
            return "정지"
        return "만료" if obj.expires_at <= timezone.now() else "활성"

    @method_decorator(sensitive_post_parameters())
    def changeform_view(self, request, object_id=None, form_url="", extra_context=None):
        try:
            # Django wraps the entire POST, including the credit grant, in one transaction.
            return super().changeform_view(request, object_id, form_url, extra_context)
        except (CreditError, DatabaseError):
            if request.method != "POST":
                raise
            self.message_user(request, "저장을 완료하지 못했습니다. 계정과 지급 내역을 확인하고 다시 시도해 주세요.", messages.ERROR)
            return redirect(request.path)

    @sensitive_variables()
    def save_model(self, request, obj, form, change):
        data = form.cleaned_data
        if change:
            updated = []
            if obj.user.is_active != data["is_active"]:
                obj.user.is_active = data["is_active"]
                updated.append("is_active")
            if data["password1"]:
                obj.user.set_password(data["password1"])
                updated.append("password")
            if updated:
                obj.user.save(update_fields=updated)
        else:
            obj.user = User.objects.create_user(
                username=f"u_{uuid.uuid4().hex}", email=data["email"], first_name="TOPIQ", password=data["password1"],
            )
        super().save_model(request, obj, form, change)
        if not change:
            grant(user_id=obj.pk, amount=500, actor=request.user, reason="데모 계정 최초 발급", entry_id=uuid.uuid4())


class GrantForm(forms.Form):
    user_id = forms.IntegerField(min_value=1, label="사용자 ID", widget=UnfoldAdminIntegerFieldWidget)
    amount = forms.IntegerField(
        min_value=1, max_value=1_000_000, label="지급 크레딧", widget=UnfoldAdminIntegerFieldWidget,
    )
    reason = forms.CharField(max_length=200, label="지급 사유", widget=UnfoldAdminTextInputWidget)
    grant_id = forms.UUIDField(widget=forms.HiddenInput)

    def clean_user_id(self):
        value = self.cleaned_data["user_id"]
        if not get_user_model().objects.filter(pk=value, is_active=True).exists():
            raise forms.ValidationError("활성 사용자를 찾을 수 없습니다.")
        return value


class BulkGrantForm(forms.Form):
    amount = forms.IntegerField(
        min_value=1, max_value=1_000_000, label="1인당 지급 크레딧", widget=UnfoldAdminIntegerFieldWidget,
    )
    reason = forms.CharField(max_length=200, label="지급 사유", widget=UnfoldAdminTextInputWidget)
    grant_id = forms.UUIDField(widget=forms.HiddenInput)


class ReadOnlyAdmin(ModelAdmin):
    def get_readonly_fields(self, request, obj=None):
        return [field.name for field in self.model._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class CurrentPlanFilter(admin.SimpleListFilter):
    title = "현재 플랜"
    parameter_name = "plan"

    def lookups(self, request, model_admin):
        return [("plus", "현재 Plus만 보기")]

    def queryset(self, request, queryset):
        if self.value() == "plus":
            return queryset.filter(active_until__isnull=False)
        return queryset


@admin.register(CreditAccount)
class CreditAccountAdmin(ReadOnlyAdmin):
    list_display = ["user_id", "email", "nickname", "current_plan", "plan_expiry", "balance", "reserved", "updated_at"]
    list_filter = [CurrentPlanFilter]
    search_fields = ["=user__id", "user__email", "user__first_name"]
    search_help_text = "이메일, 닉네임 또는 사용자 번호로 검색합니다."
    list_select_related = ["user__demo_access"]
    change_list_template = "admin/accounts/credits_list.html"
    actions = ["grant_selected"]

    def get_queryset(self, request):
        now = timezone.now()
        active = active_plans(OuterRef("user_id"), now).order_by("-plan_ends_at")
        trial = active_trials(OuterRef("user_id"), now)
        extensions = (paid_plans().filter(plan_starts_at__gt=now).order_by("plan_starts_at")
                      .only("user_id", "plan_starts_at", "plan_ends_at"))
        return super().get_queryset(request).annotate(
            active_until=Coalesce(Subquery(active.values("plan_ends_at")[:1]), Subquery(trial.values("ends_at")[:1])),
        ).prefetch_related(Prefetch("user__creditpurchase_set", queryset=extensions, to_attr="paid_extensions"))

    @admin.display(description="현재 플랜")
    def current_plan(self, obj):
        if hasattr(obj.user, "demo_access"):
            return "Demo (Plus)" if obj.user.is_active and obj.user.demo_access.expires_at > timezone.now() else "Demo (비활성)"
        return "Plus" if obj.active_until is not None else "Free"

    @admin.display(description="이용 만료 일시 (한국시간)", empty_value="—")
    def plan_expiry(self, obj):
        if hasattr(obj.user, "demo_access"):
            return timezone.localtime(obj.user.demo_access.expires_at, ZoneInfo("Asia/Seoul")).strftime("%Y-%m-%d %H:%M:%S")
        if obj.active_until is None:
            return None
        periods = ((p.plan_starts_at, p.plan_ends_at) for p in obj.user.paid_extensions)
        end = extend_plan_end(obj.active_until, periods)
        return timezone.localtime(end, ZoneInfo("Asia/Seoul")).strftime("%Y-%m-%d %H:%M:%S")

    @admin.display(description="이메일", ordering="user__email")
    def email(self, obj):
        return obj.user.email

    @admin.display(description="닉네임", ordering="user__first_name")
    def nickname(self, obj):
        return obj.user.first_name

    def has_grant_permission(self, request):
        return request.user.has_perm("accounts.add_credittransaction")

    @admin.action(description="선택한 사용자에게 크레딧 지급", permissions=["grant"])
    def grant_selected(self, request, queryset):
        if not self.has_grant_permission(request):
            raise PermissionDenied
        accounts = list(queryset.select_related("user").order_by("user_id"))
        if not accounts or any(not account.user.is_active for account in accounts):
            self.message_user(request, "활성 사용자만 선택하여 지급해 주세요.", messages.ERROR)
            return None

        user_ids = [account.user_id for account in accounts]
        confirmation = request.POST.get("confirmation")
        if confirmation:
            try:
                data = signing.loads(confirmation, salt="accounts.bulk_credit_grant")
            except signing.BadSignature:
                self.message_user(request, "지급 확인 정보가 올바르지 않습니다. 대상을 다시 선택해 주세요.", messages.ERROR)
                return None
            if data["user_ids"] != user_ids or data["actor_id"] != request.user.pk:
                self.message_user(request, "지급 대상 또는 관리자가 변경되었습니다. 대상을 다시 선택해 주세요.", messages.ERROR)
                return None
            form = BulkGrantForm(data)
        else:
            form = BulkGrantForm(request.POST if "preview" in request.POST else None,
                                 initial={"grant_id": uuid.uuid4()})

        total = None
        if form.is_bound and form.is_valid():
            amount, reason = form.cleaned_data["amount"], form.cleaned_data["reason"]
            grant_id = form.cleaned_data["grant_id"]
            total = amount * len(accounts)
            if confirmation:
                try:
                    with transaction.atomic():
                        for account in accounts:
                            # Stable per-user IDs make a repeated batch submission idempotent.
                            grant(user_id=account.user_id, amount=amount, actor=request.user, reason=reason,
                                  entry_id=uuid.uuid5(grant_id, str(account.user_id)))
                except (CreditError, DatabaseError):
                    form.add_error(None, "지급을 완료하지 못했습니다. 이번 요청의 변경 사항은 모두 취소되었습니다. 다시 시도해 주세요.")
                else:
                    self.message_user(request, f"{len(accounts)}명에게 각각 {amount}크레딧 지급을 완료했습니다.", messages.SUCCESS)
                    return redirect("admin:accounts_creditaccount_changelist")
            else:
                confirmation = signing.dumps({"user_ids": user_ids, "actor_id": request.user.pk,
                                              "amount": amount, "reason": reason, "grant_id": str(grant_id)},
                                             salt="accounts.bulk_credit_grant")

        return TemplateResponse(request, "admin/accounts/credit_bulk_grant.html", {
            **self.admin_site.each_context(request), "title": "선택한 사용자에게 크레딧 지급",
            "accounts": accounts, "form": form, "confirmation": confirmation, "total": total,
        })

    def get_urls(self):
        return [path("grant/", self.admin_site.admin_view(self.grant_view), name="accounts_creditaccount_grant")] + super().get_urls()

    def grant_view(self, request):
        if not request.user.has_perm("accounts.add_credittransaction"):
            raise PermissionDenied
        form = GrantForm(request.POST if request.method == "POST" else None, initial={"grant_id": uuid.uuid4()})
        if request.method == "POST" and form.is_valid():
            try:
                grant(user_id=form.cleaned_data["user_id"], amount=form.cleaned_data["amount"],
                      reason=form.cleaned_data["reason"], entry_id=form.cleaned_data["grant_id"], actor=request.user)
            except (CreditError, DatabaseError):
                form.add_error(None, "지급을 완료하지 못했습니다. 같은 요청으로 다시 시도하세요.")
            else:
                self.message_user(request, "크레딧 지급 내역을 저장했습니다.", messages.SUCCESS)
                return redirect("admin:accounts_creditaccount_changelist")
        return TemplateResponse(request, "admin/accounts/credit_grant.html", {
            **self.admin_site.each_context(request), "title": "크레딧 지급", "form": form,
        })


@admin.register(CreditTransaction)
class CreditTransactionAdmin(ReadOnlyAdmin):
    list_display = ["created_at", "account_id", "email", "kind", "amount", "set_id", "evaluation_id", "actor_id"]
    list_filter = ["kind"]
    search_fields = ["=account__user__id", "account__user__email", "account__user__first_name"]
    search_help_text = "이메일, 닉네임 또는 사용자 번호로 검색합니다."
    list_select_related = ["account__user"]

    @admin.display(description="이메일", ordering="account__user__email")
    def email(self, obj):
        return obj.account.user.email
