import type { Language } from "../landing-content";

interface EmailContent {
  title: string;
  send: string; sentTitle: string; sentDescription: string;
  expiry: string; resend: string; cooldown: string; change: string;
  checking: string; verified: string; finish: string; invalidTitle: string;
  restart: string;
}

export const emailContent: Record<Language, EmailContent> = {
  ko: {
    title: "이메일 인증",
    send: "인증 메일 보내기", sentTitle: "메일함을 확인해 주세요.",
    sentDescription: "아래 주소로 인증 링크를 보냈어요. 메일의 버튼을 눌러 가입을 이어가세요.",
    expiry: "링크는 15분 동안 유효해요. 메일이 보이지 않으면 스팸함도 확인해 주세요.",
    resend: "인증 메일 다시 보내기", cooldown: "{seconds}초 후 다시 보낼 수 있어요", change: "다른 이메일 사용하기",
    checking: "이메일 인증 링크를 확인하고 있어요.", verified: "인증된 이메일", finish: "이메일 인증을 마쳤어요. 닉네임과 비밀번호를 설정한 뒤 학습 설문을 작성해 주세요.",
    invalidTitle: "인증 링크를 확인해 주세요.", restart: "다시 이메일 인증하기",
  },
  en: {
    title: "Verify email",
    send: "Send verification email", sentTitle: "Check your inbox.",
    sentDescription: "We sent a verification link to the address below. Open the email to continue signing up.",
    expiry: "The link is valid for 15 minutes. Check your spam folder if the email hasn't arrived.",
    resend: "Resend verification email", cooldown: "Resend in {seconds}s", change: "Use a different email",
    checking: "Checking your verification link…", verified: "Verified email", finish: "Your email is verified. Choose your nickname and password, then complete a learning survey.",
    invalidTitle: "Check your verification link.", restart: "Verify your email again",
  },
  id: {
    title: "Verifikasi email",
    send: "Kirim email verifikasi", sentTitle: "Periksa kotak masukmu.",
    sentDescription: "Tautan verifikasi telah dikirim ke alamat berikut. Buka email untuk melanjutkan pendaftaran.",
    expiry: "Tautan berlaku selama 15 menit. Periksa folder spam jika email belum diterima.",
    resend: "Kirim ulang email verifikasi", cooldown: "Kirim ulang dalam {seconds} dtk", change: "Gunakan email lain",
    checking: "Memeriksa tautan verifikasi…", verified: "Email terverifikasi", finish: "Emailmu sudah terverifikasi. Tentukan nama panggilan dan kata sandi, lalu lengkapi survei belajar.",
    invalidTitle: "Periksa tautan verifikasimu.", restart: "Verifikasi email lagi",
  },
  zh: {
    title: "验证邮箱",
    send: "发送验证邮件", sentTitle: "请查收邮件",
    sentDescription: "我们已向以下邮箱发送验证链接。请点击邮件中的按钮继续注册。",
    expiry: "链接在 15 分钟内有效。如果没有收到邮件，请检查垃圾邮件文件夹。",
    resend: "重新发送验证邮件", cooldown: "{seconds} 秒后可重新发送", change: "使用其他邮箱",
    checking: "正在检查验证链接…", verified: "已验证的邮箱", finish: "邮箱验证成功。请设置昵称和密码，然后填写学习问卷。",
    invalidTitle: "请检查验证链接", restart: "重新验证邮箱",
  },
  vi: {
    title: "Xác minh email",
    send: "Gửi email xác minh", sentTitle: "Kiểm tra hộp thư đến",
    sentDescription: "Chúng tôi đã gửi liên kết xác minh đến địa chỉ bên dưới. Nhấn nút trong email để tiếp tục đăng ký.",
    expiry: "Liên kết có hiệu lực trong 15 phút. Nếu chưa nhận được email, hãy kiểm tra thư mục thư rác.",
    resend: "Gửi lại email xác minh", cooldown: "Gửi lại sau {seconds} giây", change: "Dùng email khác",
    checking: "Đang kiểm tra liên kết xác minh…", verified: "Email đã xác minh", finish: "Bạn đã xác minh email. Hãy đặt biệt danh và mật khẩu rồi hoàn thành khảo sát học tập.",
    invalidTitle: "Kiểm tra liên kết xác minh", restart: "Xác minh lại email",
  },
};
