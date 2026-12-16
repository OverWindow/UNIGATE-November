import json
import logging
from html import escape
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from django.conf import settings
from django.views.decorators.debug import sensitive_variables

from config.topiq_languages import language_prefix, language_tag


logger = logging.getLogger(__name__)
BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email"
MAIL_CONTENT = {
    "ko": {
        "subject": "[TOPIQ] 이메일을 인증해 주세요",
        "heading": "TOPIQ 이메일 인증",
        "body": "아래 버튼으로 이메일을 인증한 뒤 닉네임과 비밀번호를 설정해 주세요.",
        "button": "이메일 인증하기",
        "expiry": "이 링크는 15분 동안 유효합니다. 직접 요청하지 않았다면 이 메일을 무시해 주세요.",
    },
    "en": {
        "subject": "[TOPIQ] Verify your email address",
        "heading": "TOPIQ email verification",
        "body": "Verify your email below, then choose your nickname and password.",
        "button": "Verify email",
        "expiry": "This link is valid for 15 minutes. Ignore this email if you did not request it.",
    },
    "id": {
        "subject": "[TOPIQ] Verifikasi alamat emailmu",
        "heading": "Verifikasi email TOPIQ",
        "body": "Verifikasi email melalui tombol berikut, lalu tentukan nama panggilan dan kata sandimu.",
        "button": "Verifikasi email",
        "expiry": "Tautan berlaku selama 15 menit. Abaikan email ini jika kamu tidak memintanya.",
    },
    "zh": {
        "subject": "[TOPIQ] 请验证您的邮箱",
        "heading": "TOPIQ 邮箱验证",
        "body": "请点击下方按钮验证邮箱，然后设置昵称和密码。",
        "button": "验证邮箱",
        "expiry": "此链接在15分钟内有效。如果您没有发起此请求，请忽略这封邮件。",
    },
    "vi": {
        "subject": "[TOPIQ] Vui lòng xác minh địa chỉ email của bạn",
        "heading": "Xác minh email TOPIQ",
        "body": "Nhấn nút bên dưới để xác minh địa chỉ email, sau đó đặt biệt danh và mật khẩu.",
        "button": "Xác minh email",
        "expiry": "Liên kết này có hiệu lực trong 15 phút. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email này.",
    },
}

PASSWORD_MAIL_CONTENT = {
    "ko": {
        "reset": ("비밀번호 재설정", "아래 버튼을 열어 새 비밀번호를 설정해 주세요."),
        "change": ("비밀번호 변경", "비밀번호 변경을 요청한 브라우저에서 아래 버튼을 열어 새 비밀번호를 설정해 주세요."),
    },
    "en": {
        "reset": ("Reset your password", "Use the button below to choose a new password."),
        "change": ("Change your password", "Open the button below in the browser where you requested the change to choose a new password."),
    },
    "id": {
        "reset": ("Atur ulang kata sandi", "Gunakan tombol di bawah untuk membuat kata sandi baru."),
        "change": ("Ubah kata sandi", "Buka tautan di bawah melalui peramban tempat kamu meminta perubahan untuk membuat kata sandi baru."),
    },
    "zh": {
        "reset": ("重置密码", "请点击下方按钮设置新密码。"),
        "change": ("修改密码", "请使用您申请修改密码时所用的浏览器打开下方链接，设置新密码。"),
    },
    "vi": {
        "reset": ("Đặt lại mật khẩu", "Nhấn nút bên dưới để đặt mật khẩu mới."),
        "change": ("Đổi mật khẩu", "Để đặt mật khẩu mới, hãy mở liên kết bên dưới trong trình duyệt bạn đã dùng để yêu cầu đổi mật khẩu."),
    },
}


class EmailDeliveryError(Exception):
    def __init__(self, message="Email delivery is unavailable.", *, uncertain=False):
        super().__init__(message)
        self.uncertain = uncertain


@sensitive_variables()
def build_verification_email(token, language):
    # Fragments stay out of HTTP request URLs and access logs.
    link = f"{settings.TOPIQ_PUBLIC_URL}{language_prefix(language)}/verify-email#token={quote(token, safe='')}"
    return build_link_email(MAIL_CONTENT[language], language, link)


@sensitive_variables()
def build_link_email(text, language, link):
    return {
        "subject": text["subject"],
        "textContent": f"{text['heading']}\n\n{text['body']}\n\n{link}\n\n{text['expiry']}",
        "htmlContent": (
            f'<!doctype html><html lang="{language_tag(language)}"><body style="margin:0;background:#F3F4F6;'
            'font-family:Arial,sans-serif;color:#162F7F"><div style="max-width:560px;margin:0 auto;'
            'padding:32px 16px"><div style="background:#fff;border:1px solid #C9D8F7;border-radius:16px;'
            'overflow:hidden"><div style="padding:32px">'
            f'<h1 style="font-size:24px">{escape(text["heading"])}</h1>'
            f'<p style="color:#4b5563;line-height:1.8">{escape(text["body"])}</p>'
            f'<a href="{escape(link, quote=True)}" style="display:inline-block;padding:14px 22px;'
            'margin-top:16px;background:#2D5EC5;color:#fff;border-radius:10px;text-decoration:none;'
            f'font-weight:bold">{escape(text["button"])}</a><p style="margin-top:24px;padding:14px;'
            f'background:#EDF2FC;border-radius:10px;font-size:12px;line-height:1.8">{escape(text["expiry"])}</p>'
            '</div></div></div></body></html>'
        ),
    }


@sensitive_variables()
def send_verification_email(email, token, language):
    send_transactional_email(email, build_verification_email(token, language), "topiq-email-verification")


@sensitive_variables()
def send_password_email(email, token, purpose, language):
    heading, body = PASSWORD_MAIL_CONTENT[language][purpose]
    text = {"heading": heading, "subject": f"[TOPIQ] {heading}", "body": body,
            "button": heading, "expiry": MAIL_CONTENT[language]["expiry"]}
    link = f"{settings.TOPIQ_PUBLIC_URL}{language_prefix(language)}/password/confirm#token={quote(token, safe='')}"
    send_transactional_email(email, build_link_email(text, language, link), f"topiq-password-{purpose}")


@sensitive_variables()
def send_transactional_email(email, content, tag):
    if not settings.BREVO_API_KEY or not settings.BREVO_SENDER_EMAIL:
        raise EmailDeliveryError("Email delivery is not configured.")
    payload = {
        "sender": {"email": settings.BREVO_SENDER_EMAIL, "name": settings.BREVO_SENDER_NAME},
        "to": [{"email": email, "contactPixelTrackingConsent": False}],
        **content,
        "tags": [tag],
    }
    request = Request(BREVO_ENDPOINT, data=json.dumps(payload).encode("utf-8"), method="POST", headers={
        "accept": "application/json", "content-type": "application/json", "api-key": settings.BREVO_API_KEY,
    })
    try:
        with urlopen(request, timeout=10) as response:
            data = json.loads(response.read(65_537))
        if not isinstance(data, dict) or not isinstance(data.get("messageId"), str) or not data["messageId"]:
            raise ValueError("Missing message id")
    except HTTPError as error:
        logger.warning("Brevo rejected transactional email (HTTP %s).", error.code)
        error.close()
        raise EmailDeliveryError("Email delivery is unavailable.") from None
    except (URLError, OSError, ValueError, TypeError):
        logger.warning("Transactional email receipt could not be confirmed.")
        raise EmailDeliveryError(uncertain=True) from None
