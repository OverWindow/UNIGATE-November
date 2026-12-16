import type { Language } from "./locale-path";
export type { Language };

interface LandingContent {
  navigation: [string, string, string, string, string, string];
  accessibility: {
    home: string;
    language: string;
    openMenu: string;
    closeMenu: string;
    skip: string;
    navigation: string;
    loading: string;
  };
  footer: { parent: string; top: string; licenses: string; trademark: string; billing: string; settings: string; typingRhythm: string; orbitRhythm: string };
}

export const landingContent: Record<Language, LandingContent> = {
  ko: {
    navigation: ["홈", "요금제", "PBT", "IBT", "단어장", "AI 쓰기 튜터"],
    accessibility: {
      home: "TOPIQ 처음으로",
      language: "화면 언어 선택",
      openMenu: "메뉴 열기",
      closeMenu: "메뉴 닫기",
      skip: "본문으로 바로가기",
      navigation: "페이지 메뉴",
      loading: "페이지를 불러오는 중",
    },
    footer: { parent: "UNIGATE 소개", top: "맨 위로", licenses: "오픈소스 라이선스", trademark: "UNIGATE는 등록상표입니다. 대한민국 출원 제40-2026-0039342호, 인도네시아 등록 제IDM001488588호.", billing: "결제·환불 문의", settings: "설정", typingRhythm: "한글 타자 리듬게임", orbitRhythm: "도는 한글" },
  },
  en: {
    navigation: ["Home", "Plans", "PBT", "IBT", "Vocabulary", "AI Writing Tutor"],
    accessibility: {
      home: "TOPIQ home",
      language: "Choose a language",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      skip: "Skip to content",
      navigation: "Page navigation",
      loading: "Loading page",
    },
    footer: { parent: "About UNIGATE", top: "Back to top", licenses: "Open-source licenses", trademark: "UNIGATE is a registered trademark. Republic of Korea application No. 40-2026-0039342 and Indonesia registration No. IDM001488588.", billing: "Payment and refund inquiries", settings: "Settings", typingRhythm: "Korean typing rhythm game", orbitRhythm: "Hangul Orbit" },
  },
  id: {
    navigation: ["Beranda", "Paket", "PBT", "IBT", "Kosakata", "Tutor Menulis AI"],
    accessibility: {
      home: "Beranda TOPIQ",
      language: "Pilih bahasa",
      openMenu: "Buka menu",
      closeMenu: "Tutup menu",
      skip: "Langsung ke konten",
      navigation: "Navigasi halaman",
      loading: "Memuat halaman",
    },
    footer: { parent: "Tentang UNIGATE", top: "Kembali ke atas", licenses: "Lisensi sumber terbuka", trademark: "UNIGATE adalah merek terdaftar. Permohonan Republik Korea No. 40-2026-0039342 dan pendaftaran Indonesia No. IDM001488588.", billing: "Pertanyaan pembayaran dan pengembalian dana", settings: "Pengaturan", typingRhythm: "Game ritme mengetik Hangeul", orbitRhythm: "Orbit Hangeul" },
  },
  zh: {
    navigation: ["首页", "套餐", "PBT", "IBT", "单词本", "AI 写作导师"],
    accessibility: {
      home: "返回 TOPIQ 首页", language: "选择界面语言", openMenu: "打开菜单", closeMenu: "关闭菜单",
      skip: "跳到正文", navigation: "网站导航", loading: "正在加载页面",
    },
    footer: { parent: "关于 UNIGATE", top: "返回顶部", licenses: "开源许可证", trademark: "UNIGATE 是注册商标。韩国申请号 40-2026-0039342，印度尼西亚注册号 IDM001488588。", billing: "支付与退款咨询", settings: "设置", typingRhythm: "韩文节奏打字", orbitRhythm: "韩文轨道" },
  },
  vi: {
    navigation: ["Trang chủ", "Gói dịch vụ", "PBT", "IBT", "Sổ từ vựng", "Gia sư viết AI"],
    accessibility: {
      home: "Về trang chủ TOPIQ", language: "Chọn ngôn ngữ hiển thị", openMenu: "Mở menu", closeMenu: "Đóng menu",
      skip: "Chuyển đến nội dung chính", navigation: "Điều hướng trang", loading: "Đang tải trang",
    },
    footer: { parent: "Giới thiệu UNIGATE", top: "Về đầu trang", licenses: "Giấy phép nguồn mở", trademark: "UNIGATE là nhãn hiệu đã đăng ký. Số đơn tại Hàn Quốc 40-2026-0039342, số đăng ký tại Indonesia IDM001488588.", billing: "Hỗ trợ thanh toán và hoàn tiền", settings: "Cài đặt", typingRhythm: "Gõ Hangul theo nhịp", orbitRhythm: "Quỹ đạo Hangul" },
  },
};
