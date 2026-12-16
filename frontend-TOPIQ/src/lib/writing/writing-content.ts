import type { Language } from "../landing-content";

interface WritingCopy {
  title: string; intro: string; set: string;
  loading: string; empty: string; error: string; notFound: string; retry: string; back: string;
  question: string; navigation: string; previous: string; next: string; data: string;
  source: string; unit: string; category: string; types: Record<number, string>;
  submissionHistory: string; submitted: string; notSubmitted: string;
  viewQuestion: string; close: string;
  unlock: string; reopen: string; unlockTitle: string; unlockNote: string; priceBreakdown: string; unlocking: string; unlockError: string; insufficientCredits: string;
  lockedTitle: string; loginRequired: string; loginToOpen: string;
  catalog: { history: string };
}

export const writingContent: Record<Language, WritingCopy> = {
  ko: {
    lockedTitle: "잠긴 쓰기 세트입니다", loginRequired: "문제를 열람하려면 먼저 로그인해 주세요.", loginToOpen: "로그인 후 열기",
    unlock: "{credits}크레딧으로 세트 열기", reopen: "다시 열기", unlockTitle: "세트를 열고 쓰기 연습을 시작하세요",
    unlockNote: "최초 열람 시 한 번만 차감합니다. 같은 세트는 추가 차감 없이 다시 열 수 있습니다.",
    priceBreakdown: "{number}번: {credits}크레딧", unlocking: "세트를 여는 중…", unlockError: "열람 처리를 확인하지 못했습니다. 다시 시도해도 같은 세트는 중복 차감하지 않습니다.",
    insufficientCredits: "세트를 열기 위한 크레딧이 부족합니다.",
    viewQuestion: "{number}번 문제 보기", close: "닫기",
    title: "AI 쓰기 튜터",
    intro: "TOPIK II 쓰기를 연습하고, AI 평가와 첨삭으로 글을 다듬어 보세요.",
    set: "쓰기 세트",
    submissionHistory: "제출 이력", submitted: "제출 이력 있음", notSubmitted: "제출 이력 없음",
    catalog: { history: "내 평가 기록" },
    loading: "쓰기 문제를 불러오고 있습니다.", empty: "아직 준비된 PBT 쓰기 세트가 없습니다.",
    error: "문제를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", notFound: "이 쓰기 세트를 찾을 수 없습니다.",
    retry: "다시 시도", back: "세트 목록", question: "문항", navigation: "문항 이동", previous: "이전 문제", next: "다음 문제",
    data: "자료 수치 보기", source: "자료 출처", unit: "단위", category: "항목",
    types: { 51: "실용문 완성", 52: "설명문 완성", 53: "자료 설명", 54: "주제 글쓰기" },
  },
  en: {
    lockedTitle: "This writing set is locked", loginRequired: "Sign in to access the questions.", loginToOpen: "Sign in to open",
    unlock: "Open set for {credits} credits", reopen: "Open again", unlockTitle: "Open this set to start writing",
    unlockNote: "Credits are charged only on first access. You can reopen the same set without an additional charge.",
    priceBreakdown: "Question {number}: {credits} credits", unlocking: "Opening set…", unlockError: "We could not confirm access. Retrying will not charge twice for the same set.",
    insufficientCredits: "You do not have enough credits to open this set.",
    viewQuestion: "View question {number}", close: "Close",
    title: "AI Writing Tutor",
    intro: "Practice TOPIK II writing and refine your work with AI feedback and corrections.",
    set: "Writing set",
    submissionHistory: "Submissions", submitted: "Previously submitted", notSubmitted: "Not submitted yet",
    catalog: { history: "My evaluations" },
    loading: "Loading writing questions…", empty: "No PBT writing sets are available yet.",
    error: "Unable to load the questions. Please try again.", notFound: "This writing set could not be found.",
    retry: "Try again", back: "All sets", question: "Question", navigation: "Question navigation", previous: "Previous question", next: "Next question",
    data: "View data values", source: "Source", unit: "Unit", category: "Category",
    types: { 51: "Practical text", 52: "Explanatory text", 53: "Describing data", 54: "Essay writing" },
  },
  id: {
    lockedTitle: "Paket menulis ini terkunci", loginRequired: "Silakan masuk untuk mengakses soal.", loginToOpen: "Masuk untuk membuka",
    unlock: "Buka paket dengan {credits} kredit", reopen: "Buka kembali", unlockTitle: "Buka paket ini untuk mulai menulis",
    unlockNote: "Kredit hanya dipotong saat pertama dibuka. Paket yang sama dapat dibuka kembali tanpa biaya tambahan.",
    priceBreakdown: "Soal {number}: {credits} kredit", unlocking: "Membuka paket…", unlockError: "Akses belum dapat dipastikan. Mencoba lagi tidak akan memotong kredit dua kali untuk paket yang sama.",
    insufficientCredits: "Kredit tidak cukup untuk membuka paket ini.",
    viewQuestion: "Lihat soal {number}", close: "Tutup",
    title: "Tutor Menulis AI",
    intro: "Berlatih menulis TOPIK II dan sempurnakan tulisan dengan penilaian serta koreksi AI.",
    set: "Paket menulis",
    submissionHistory: "Riwayat kiriman", submitted: "Pernah dikirim", notSubmitted: "Belum dikirim",
    catalog: { history: "Penilaian saya" },
    loading: "Memuat soal menulis…", empty: "Belum ada paket menulis PBT yang tersedia.",
    error: "Soal tidak dapat dimuat. Silakan coba lagi.", notFound: "Paket menulis ini tidak ditemukan.",
    retry: "Coba lagi", back: "Semua paket", question: "Soal", navigation: "Navigasi soal", previous: "Soal sebelumnya", next: "Soal berikutnya",
    data: "Lihat nilai data", source: "Sumber", unit: "Satuan", category: "Kategori",
    types: { 51: "Teks praktis", 52: "Teks penjelasan", 53: "Menjelaskan data", 54: "Menulis esai" },
  },
  zh: {
    lockedTitle: "这套写作题尚未解锁", loginRequired: "请先登录再查看试题。", loginToOpen: "登录后查看",
    unlock: "使用 {credits} 积分解锁", reopen: "再次打开", unlockTitle: "解锁本套试题，开始写作练习",
    unlockNote: "仅首次解锁时扣除积分。再次打开同一套题无需额外积分。",
    priceBreakdown: "第 {number} 题：{credits} 积分", unlocking: "正在解锁…", unlockError: "暂时无法确认解锁结果，重试时不会重复扣除同一套题的积分。",
    insufficientCredits: "积分不足，无法解锁这套试题。",
    viewQuestion: "查看第 {number} 题", close: "关闭",
    title: "AI 写作导师",
    intro: "练习 TOPIK II 写作，根据 AI 评估和修改建议完善文章。",
    set: "写作套题",
    submissionHistory: "提交记录", submitted: "已提交过", notSubmitted: "尚未提交",
    catalog: { history: "我的评估记录" },
    loading: "正在加载写作试题…", empty: "暂无可用的 PBT 写作套题。",
    error: "无法加载试题，请稍后重试。", notFound: "找不到这套写作题。",
    retry: "重试", back: "套题列表", question: "题目", navigation: "切换试题", previous: "上一题", next: "下一题",
    data: "查看数据", source: "资料来源", unit: "单位", category: "项目",
    types: { 51: "应用文填空", 52: "说明文填空", 53: "描述资料", 54: "主题写作" },
  },
  vi: {
    lockedTitle: "Bộ đề viết này đang bị khóa", loginRequired: "Hãy đăng nhập để xem câu hỏi.", loginToOpen: "Đăng nhập để mở",
    unlock: "Mở bộ đề với {credits} điểm", reopen: "Mở lại", unlockTitle: "Mở bộ đề để bắt đầu luyện viết",
    unlockNote: "Điểm chỉ bị trừ khi mở lần đầu. Bạn có thể mở lại bộ đề này mà không mất thêm điểm.",
    priceBreakdown: "Câu {number}: {credits} điểm", unlocking: "Đang mở bộ đề…", unlockError: "Chưa xác nhận được kết quả mở bộ đề. Nếu thử lại, bạn sẽ không bị trừ điểm lần nữa cho cùng bộ đề.",
    insufficientCredits: "Bạn không đủ điểm để mở bộ đề này.",
    viewQuestion: "Xem câu {number}", close: "Đóng",
    title: "Gia sư viết AI",
    intro: "Luyện viết TOPIK II và hoàn thiện bài viết dựa trên đánh giá và gợi ý chỉnh sửa của AI.",
    set: "Bộ đề viết",
    submissionHistory: "Lịch sử nộp bài", submitted: "Đã từng nộp", notSubmitted: "Chưa nộp",
    catalog: { history: "Lịch sử đánh giá" },
    loading: "Đang tải đề viết…", empty: "Chưa có bộ đề viết PBT nào.",
    error: "Không tải được câu hỏi. Vui lòng thử lại sau.", notFound: "Không tìm thấy bộ đề viết này.",
    retry: "Thử lại", back: "Danh sách bộ đề", question: "Câu", navigation: "Chuyển câu hỏi", previous: "Câu trước", next: "Câu sau",
    data: "Xem số liệu", source: "Nguồn", unit: "Đơn vị", category: "Hạng mục",
    types: { 51: "Hoàn thành văn bản thực dụng", 52: "Hoàn thành văn bản thuyết minh", 53: "Mô tả số liệu", 54: "Viết bài theo chủ đề" },
  },
};
