import type { Language } from "../landing-content";

interface Copy {
  answer: string; evaluate: string; history: string;
  unavailable: string; loading: string; processing: string; succeeded: string; failed: string;
  check: string; uncertain: string; retrySame: string; empty: string; result: string; original: string;
  tasks: string; corrections: string; review: string; next: string;
  previous: string; count: string; savedQuestion: string;
  processingShort: string; close: string; totalScore: string; points: string; details: string;
  reviewing: string; reviewHints: Record<"blanks" | "data" | "essay", [string, string]>; historyHint: string;
  before: string; after: string; viewResult: string; applyCorrection: string; undoCorrection: string; correctedAnswer: string;
  practice: {
    start: string; target: string; input: string; check: string; differences: string; missing: string; extra: string;
    space: string; newline: string; complete: string; recall: string; recallHint: string; next: string;
  };
  login: string; loginNotice: string;
  answerFormat: string; plainFormat: string; manuscriptFormat: string;
  errors: Record<string, string>;
  scoreLabels: Record<string, string>; shortScoreLabels: Record<string, string>; taskStatuses: Record<string, string>;
}

export const evaluationContent: Record<Language, Copy> = {
  ko: {
    scoreLabels: { a: "㉠", b: "㉡", content: "내용 및 수행 과제", organization: "글의 전개 구조", language: "언어 사용" },
    shortScoreLabels: { a: "㉠", b: "㉡", content: "내용 과제", organization: "구성", language: "언어" },
    taskStatuses: { "충족": "충족", "부분 충족": "부분 충족", "미충족": "미충족" },
    answerFormat: "답안 입력 형식", plainFormat: "일반", manuscriptFormat: "원고지",
    answer: "내 답안", evaluate: "평가 요청", history: "내 평가 이력",
    unavailable: "이 문항은 아직 평가를 이용할 수 없습니다.", loading: "불러오는 중입니다.",
    processing: "평가 중입니다. 결과는 평가 이력에서도 확인할 수 있습니다.", succeeded: "평가 완료", failed: "평가 실패 · 횟수 미차감",
    check: "처리 상태 확인", uncertain: "접수 또는 완료 여부를 확인하지 못했습니다. 상태를 확인하거나 같은 요청으로 다시 시도하세요.",
    retrySame: "같은 요청 다시 확인", empty: "아직 내역이 없습니다.", result: "평가 결과", original: "제출한 원본 답안",
    tasks: "과제 수행", corrections: "수정 제안", review: "검토 사항",
    next: "다음", previous: "이전",
    count: "공백 포함 · 줄바꿈 제외", savedQuestion: "제출 당시 문제",
    processingShort: "평가 중…", close: "닫기", totalScore: "총점", points: "점", details: "상세히 보기",
    reviewing: "답안을 살펴보고 있어요",
    reviewHints: {
      blanks: ["빈칸에 쓴 말이 앞뒤 내용과 잘 이어지는지 봐요.", "문법과 말투가 문장에 잘 맞는지 살펴봐요."],
      data: ["자료의 주요 내용이 글에 잘 담겼는지 봐요.", "수치와 특징을 정확하게 설명했는지 살펴봐요."],
      essay: ["글에서 주장하려는 바가 분명한지 봐요.", "이유와 예시가 주장을 잘 뒷받침하는지 살펴봐요."],
    },
    historyHint: "결과는 ‘내 평가 이력’에서도 확인할 수 있어요.",
    applyCorrection: "수정", undoCorrection: "되돌리기", correctedAnswer: "수정 미리보기",
    before: "수정 전", after: "수정 제안", viewResult: "평가 결과 보기",
    practice: {
      start: "직접 써 보기", target: "따라 쓸 내용", input: "내 연습 답안", check: "확인",
      differences: "표시된 부분을 고쳐 보세요.", missing: "추가할 부분", extra: "지울 부분",
      space: "공백", newline: "줄바꿈", complete: "연습 완료", recall: "가리고 다시 쓰기",
      recallHint: "원래 답안과 수정 이유를 보고 다시 써 보세요.", next: "다음 수정 제안",
    },
    login: "로그인", loginNotice: "로그인 후 열람한 세트의 쓰기 평가를 이용할 수 있습니다.",
    errors: {
      set_locked: "먼저 세트를 열어 주세요.", evaluation_limit_reached: "이 문항은 평가 한도 20회에 도달해 더 이상 평가를 요청할 수 없습니다.",
      insufficient_credits: "크레딧이 부족해요", price_changed: "평가 조건이 변경됐습니다. 새 조건을 확인한 뒤 다시 요청하세요.",
      evaluation_busy: "다른 평가가 진행 중입니다. 잠시 후 다시 요청하세요.", rate_limited: "요청이 많습니다. 잠시 후 다시 시도하세요.",
      evaluation_unavailable: "평가 서비스가 아직 준비되지 않았습니다.", question_unavailable: "문항 형식을 확인해야 해 평가할 수 없습니다.",
      invalid_submission: "답안 형식과 최대 길이를 확인해 주세요.", not_found: "저장된 평가 또는 문제를 찾지 못했습니다.",
      authentication_required: "다시 로그인해 주세요.", default: "불러오지 못했습니다. 잠시 후 다시 확인해 주세요.",
    },
  },
  en: {
    scoreLabels: { a: "㉠", b: "㉡", content: "Content and task fulfillment", organization: "Organization", language: "Language use" },
    shortScoreLabels: { a: "㉠", b: "㉡", content: "Content", organization: "Structure", language: "Language" },
    taskStatuses: { "충족": "Met", "부분 충족": "Partially met", "미충족": "Not met" },
    answerFormat: "Answer format", plainFormat: "Plain", manuscriptFormat: "Manuscript",
    answer: "Your answer", evaluate: "Request evaluation", history: "My evaluations",
    unavailable: "Evaluation is not yet available for this question.", loading: "Loading…",
    processing: "Evaluation in progress. You can also check your history.", succeeded: "Completed", failed: "Evaluation failed · No attempt used",
    check: "Check status", uncertain: "Receipt or completion could not be confirmed. Check the status or retry the same request.",
    retrySame: "Retry the same request", empty: "No records yet.", result: "Evaluation result", original: "Submitted answer",
    tasks: "Task completion", corrections: "Suggested corrections", review: "Review notes",
    next: "Next", previous: "Previous",
    count: "Including spaces, excluding line breaks", savedQuestion: "Question at submission",
    processingShort: "Evaluating…", close: "Close", totalScore: "Total score", points: "points", details: "View details",
    reviewing: "We’re reviewing your answer",
    reviewHints: {
      blanks: ["We’re checking how your words fit the surrounding text.", "We’re checking whether the grammar and tone fit the sentence."],
      data: ["We’re checking how well your answer covers the main points in the data.", "We’re checking how accurately you describe the figures and key features."],
      essay: ["We’re checking how clearly you state your argument.", "We’re looking at how your reasons and examples support your argument."],
    },
    historyHint: "You can also find your result in “My evaluations”.",
    applyCorrection: "Apply", undoCorrection: "Undo", correctedAnswer: "Correction preview",
    before: "Before", after: "Suggested change", viewResult: "View evaluation result",
    practice: {
      start: "Try writing it", target: "Text to copy", input: "Your practice answer", check: "Check",
      differences: "Revise the highlighted parts.", missing: "Add", extra: "Remove",
      space: "Space", newline: "Line break", complete: "Practice complete", recall: "Hide and try again",
      recallHint: "Use your original answer and the feedback to write it again.", next: "Next suggestion",
    },
    login: "Sign in", loginNotice: "Sign in to evaluate answers in sets you have opened.",
    errors: {
      set_locked: "Open this set first.", evaluation_limit_reached: "This question has reached the limit of 20 evaluations. No further evaluations can be requested.",
      insufficient_credits: "You do not have enough available credits.", price_changed: "Evaluation terms changed. Review the updated terms before submitting again.",
      evaluation_busy: "Another evaluation is in progress. Please try again shortly.", rate_limited: "Too many requests. Please try again later.",
      evaluation_unavailable: "Evaluation is not configured yet.", question_unavailable: "The question format needs to be checked.",
      invalid_submission: "Check the answer format and maximum length.", not_found: "The saved evaluation or question could not be found.",
      authentication_required: "Please sign in again.", default: "Unable to load. Please try again.",
    },
  },
  id: {
    scoreLabels: { a: "㉠", b: "㉡", content: "Isi dan pemenuhan tugas", organization: "Struktur tulisan", language: "Penggunaan bahasa" },
    shortScoreLabels: { a: "㉠", b: "㉡", content: "Isi", organization: "Struktur", language: "Bahasa" },
    taskStatuses: { "충족": "Terpenuhi", "부분 충족": "Sebagian terpenuhi", "미충족": "Belum terpenuhi" },
    answerFormat: "Format jawaban", plainFormat: "Biasa", manuscriptFormat: "Kertas kotak",
    answer: "Jawaban Anda", evaluate: "Minta penilaian", history: "Riwayat penilaian",
    unavailable: "Penilaian belum tersedia untuk soal ini.", loading: "Memuat…",
    processing: "Penilaian berlangsung. Hasil juga tersedia di riwayat.", succeeded: "Selesai", failed: "Penilaian gagal · Jatah tidak berkurang",
    check: "Periksa status", uncertain: "Penerimaan atau penyelesaian belum dapat dipastikan. Periksa status atau ulangi permintaan yang sama.",
    retrySame: "Ulangi permintaan yang sama", empty: "Belum ada riwayat.", result: "Hasil penilaian", original: "Jawaban yang dikirim",
    tasks: "Pemenuhan tugas", corrections: "Saran perbaikan", review: "Catatan tinjauan",
    next: "Berikutnya", previous: "Sebelumnya",
    count: "Termasuk spasi, tanpa baris baru", savedQuestion: "Soal saat dikirim",
    processingShort: "Menilai…", close: "Tutup", totalScore: "Skor total", points: "poin", details: "Lihat detail",
    reviewing: "Kami sedang menilai jawaban Anda",
    reviewHints: {
      blanks: ["Kami memeriksa apakah isian Anda sesuai dengan teks di sekitarnya.", "Kami memeriksa apakah tata bahasa dan gaya bahasa Anda sesuai dengan kalimatnya."],
      data: ["Kami melihat apakah tulisan Anda memuat informasi utama dari data.", "Kami memeriksa ketepatan uraian Anda tentang angka dan ciri utama data."],
      essay: ["Kami melihat apakah pendapat Anda disampaikan dengan jelas.", "Kami melihat bagaimana alasan dan contoh mendukung pendapat Anda."],
    },
    historyHint: "Anda juga bisa melihat hasilnya di “Riwayat penilaian”.",
    applyCorrection: "Perbaiki", undoCorrection: "Urungkan", correctedAnswer: "Pratinjau perbaikan",
    before: "Sebelum", after: "Saran perubahan", viewResult: "Lihat hasil penilaian",
    practice: {
      start: "Coba tulis sendiri", target: "Teks untuk disalin", input: "Jawaban latihan Anda", check: "Periksa",
      differences: "Perbaiki bagian yang ditandai.", missing: "Tambahkan", extra: "Hapus",
      space: "Spasi", newline: "Baris baru", complete: "Latihan selesai", recall: "Sembunyikan dan tulis lagi",
      recallHint: "Gunakan jawaban awal dan alasan perbaikannya untuk menulis ulang.", next: "Saran berikutnya",
    },
    login: "Masuk", loginNotice: "Masuk untuk menilai jawaban pada paket yang sudah dibuka.",
    errors: {
      set_locked: "Buka paket ini terlebih dahulu.", evaluation_limit_reached: "Soal ini telah mencapai batas 20 penilaian. Penilaian tambahan tidak dapat diminta.",
      insufficient_credits: "Kredit yang tersedia tidak cukup.", price_changed: "Ketentuan penilaian berubah. Periksa ketentuan terbaru sebelum mengirim ulang.",
      evaluation_busy: "Penilaian lain sedang berlangsung. Coba lagi sebentar.", rate_limited: "Terlalu banyak permintaan. Coba lagi nanti.",
      evaluation_unavailable: "Layanan penilaian belum disiapkan.", question_unavailable: "Format soal perlu diperiksa.",
      invalid_submission: "Periksa format dan panjang maksimum jawaban.", not_found: "Penilaian atau soal tidak ditemukan.",
      authentication_required: "Silakan masuk kembali.", default: "Tidak dapat memuat. Silakan coba lagi.",
    },
  },
  zh: {
    scoreLabels: { a: "㉠", b: "㉡", content: "内容与任务完成度", organization: "文章结构", language: "语言运用" },
    shortScoreLabels: { a: "㉠", b: "㉡", content: "内容", organization: "结构", language: "语言" },
    taskStatuses: { "충족": "符合", "부분 충족": "部分符合", "미충족": "不符合" },
    answerFormat: "答题格式", plainFormat: "普通文本", manuscriptFormat: "方格稿纸",
    answer: "我的答案", evaluate: "提交评估", history: "我的评估记录",
    unavailable: "本题暂不支持评估。", loading: "加载中…",
    processing: "正在评估，也可在评估记录中查看结果。", succeeded: "评估完成", failed: "评估失败，未扣除次数",
    check: "查看处理状态", uncertain: "暂时无法确认请求是否已收到或处理完毕。请查看状态或重试同一请求。",
    retrySame: "重试同一请求", empty: "暂无记录。", result: "评估结果", original: "提交的原始答案",
    tasks: "任务完成情况", corrections: "修改建议", review: "注意事项",
    next: "下一页", previous: "上一页",
    count: "含空格，不含换行", savedQuestion: "提交时的题目",
    processingShort: "评估中…", close: "关闭", totalScore: "总分", points: "分", details: "查看详情",
    reviewing: "正在查看你的答案",
    reviewHints: {
      blanks: ["正在检查填入的内容是否与上下文衔接。", "正在检查语法和语气是否符合句意。"],
      data: ["正在检查文章是否涵盖了资料中的要点。", "正在检查对数据和特征的描述是否准确。"],
      essay: ["正在检查文章的观点是否明确。", "正在检查理由和例子能否有力地支持观点。"],
    },
    historyHint: "也可以在“我的评估记录”中查看结果。",
    applyCorrection: "应用", undoCorrection: "撤销", correctedAnswer: "修改预览",
    before: "修改前", after: "修改建议", viewResult: "查看评估结果",
    practice: {
      start: "动手写一写", target: "跟写内容", input: "我的练习答案", check: "检查",
      differences: "请修改标出的部分。", missing: "需要添加", extra: "需要删除",
      space: "空格", newline: "换行", complete: "练习完成", recall: "隐藏后重写",
      recallHint: "参考原答案和修改理由，再写一次。", next: "下一条修改建议",
    },
    login: "登录", loginNotice: "登录后即可评估已解锁套题中的写作答案。",
    errors: {
      set_locked: "请先解锁这套试题。", evaluation_limit_reached: "本题已达到 20 次评估上限，无法再次申请评估。",
      insufficient_credits: "可用积分不足。", price_changed: "评估条件已变更，请确认新条件后重新提交。",
      evaluation_busy: "另一项评估正在进行，请稍后重试。", rate_limited: "请求过多，请稍后重试。",
      evaluation_unavailable: "评估服务尚未就绪。", question_unavailable: "本题格式有待确认，暂时无法评估。",
      invalid_submission: "请检查答案格式和长度上限。", not_found: "找不到已保存的评估或试题。",
      authentication_required: "请重新登录。", default: "加载失败，请稍后重试。",
    },
  },
  vi: {
    scoreLabels: { a: "㉠", b: "㉡", content: "Nội dung và mức độ đáp ứng yêu cầu", organization: "Bố cục bài viết", language: "Cách dùng ngôn ngữ" },
    shortScoreLabels: { a: "㉠", b: "㉡", content: "Nội dung", organization: "Bố cục", language: "Ngôn ngữ" },
    taskStatuses: { "충족": "Đạt", "부분 충족": "Đạt một phần", "미충족": "Chưa đạt" },
    answerFormat: "Định dạng nhập bài", plainFormat: "Văn bản", manuscriptFormat: "Giấy ô vuông",
    answer: "Bài làm của bạn", evaluate: "Yêu cầu đánh giá", history: "Lịch sử đánh giá",
    unavailable: "Câu này chưa hỗ trợ đánh giá.", loading: "Đang tải…",
    processing: "Đang đánh giá. Bạn cũng có thể xem kết quả trong lịch sử đánh giá.", succeeded: "Đã đánh giá", failed: "Đánh giá thất bại · Không trừ lượt",
    check: "Kiểm tra trạng thái", uncertain: "Chưa xác nhận được yêu cầu đã được tiếp nhận hay xử lý xong. Hãy kiểm tra trạng thái hoặc gửi lại cùng yêu cầu.",
    retrySame: "Thử lại cùng yêu cầu", empty: "Chưa có bản ghi nào.", result: "Kết quả đánh giá", original: "Bài gốc đã nộp",
    tasks: "Mức độ đáp ứng yêu cầu", corrections: "Gợi ý chỉnh sửa", review: "Điểm cần xem lại",
    next: "Tiếp", previous: "Trước",
    count: "Tính cả khoảng trắng, không tính ký tự xuống dòng", savedQuestion: "Đề bài lúc nộp",
    processingShort: "Đang đánh giá…", close: "Đóng", totalScore: "Tổng điểm", points: "điểm", details: "Xem chi tiết",
    reviewing: "Đang xem xét bài làm của bạn",
    reviewHints: {
      blanks: ["Đang kiểm tra xem phần điền vào chỗ trống có phù hợp với ngữ cảnh không.", "Đang kiểm tra ngữ pháp và giọng văn trong câu."],
      data: ["Đang kiểm tra xem bài viết đã nêu đủ các ý chính trong tư liệu chưa.", "Đang kiểm tra độ chính xác khi mô tả số liệu và đặc điểm."],
      essay: ["Đang xem xét mức độ rõ ràng của luận điểm.", "Đang kiểm tra xem lý do và ví dụ có làm rõ luận điểm không."],
    },
    historyHint: "Bạn cũng có thể xem kết quả trong mục “Lịch sử đánh giá”.",
    applyCorrection: "Áp dụng", undoCorrection: "Hoàn tác", correctedAnswer: "Xem trước bài đã sửa",
    before: "Trước khi sửa", after: "Gợi ý chỉnh sửa", viewResult: "Xem kết quả đánh giá",
    practice: {
      start: "Thử tự viết", target: "Nội dung cần chép", input: "Bài luyện viết của bạn", check: "Kiểm tra",
      differences: "Hãy sửa những phần được đánh dấu.", missing: "Cần thêm", extra: "Cần xóa",
      space: "Khoảng trắng", newline: "Xuống dòng", complete: "Đã luyện tập xong", recall: "Ẩn và viết lại",
      recallHint: "Dựa vào bài gốc và lý do chỉnh sửa để viết lại.", next: "Gợi ý tiếp theo",
    },
    login: "Đăng nhập", loginNotice: "Đăng nhập để yêu cầu đánh giá bài viết trong bộ đề đã mở.",
    errors: {
      set_locked: "Hãy mở bộ đề này trước.", evaluation_limit_reached: "Câu này đã đạt giới hạn 20 lượt đánh giá. Bạn không thể yêu cầu đánh giá thêm.",
      insufficient_credits: "Bạn không đủ điểm.", price_changed: "Điều kiện đánh giá đã thay đổi. Hãy xem điều kiện mới trước khi yêu cầu lại.",
      evaluation_busy: "Một bài khác đang được đánh giá. Vui lòng thử lại sau.", rate_limited: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
      evaluation_unavailable: "Dịch vụ đánh giá chưa sẵn sàng.", question_unavailable: "Cần kiểm tra định dạng câu hỏi trước khi đánh giá.",
      invalid_submission: "Hãy kiểm tra định dạng và độ dài tối đa của bài làm.", not_found: "Không tìm thấy bản đánh giá đã lưu hoặc câu hỏi.",
      authentication_required: "Vui lòng đăng nhập lại.", default: "Không tải được. Vui lòng thử lại sau.",
    },
  },
};

export function answerLength(value: string): number {
  return Array.from(value.replace(/\r\n?/g, "\n").replace(/\n/g, "")).length;
}
