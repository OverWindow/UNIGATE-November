import type { Language } from "./landing-content";

export const demoContent = {
  ko: {
    expires: "데모 만료",
    billing: "데모 계정에서는 결제, 구독, 환불을 이용할 수 없습니다.",
    password: "데모 계정의 비밀번호는 관리자만 변경할 수 있습니다.",
  },
  en: {
    expires: "Demo ends",
    billing: "Payments, subscriptions and refunds are unavailable on demo accounts.",
    password: "Only an administrator can change the password for a demo account.",
  },
  id: {
    expires: "Demo berakhir",
    billing: "Pembayaran, langganan, dan pengembalian dana tidak tersedia untuk akun demo.",
    password: "Hanya administrator yang dapat mengubah kata sandi akun demo.",
  },
  zh: {
    expires: "演示账号到期时间",
    billing: "演示账号无法付款、订阅或申请退款。",
    password: "只有管理员可以更改演示账号的密码。",
  },
  vi: {
    expires: "Tài khoản demo hết hạn",
    billing: "Tài khoản demo không thể thanh toán, đăng ký gói hoặc yêu cầu hoàn tiền.",
    password: "Chỉ quản trị viên mới có thể đổi mật khẩu của tài khoản demo.",
  },
};

export function demoExpiry(language: Language, value: string) {
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "Asia/Seoul",
  }).format(new Date(value));
  return `${date} KST`;
}
