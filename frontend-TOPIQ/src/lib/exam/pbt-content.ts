import type { Language } from "../landing-content";
import type { ExamFormat } from "./exam-content";

const ko = {
  title: "PBT 모의고사", intro: "영역과 응시 방식을 선택하세요. 한 세트는 50문항, 100점 만점입니다.",
  reading: "읽기", listening: "듣기", practice: "연습", timed: "실전", unlimited: "시간 제한 없음",
  practiceHint: "충분히 생각하고 자유롭게 풀어보세요.", timedHint: "읽기 제한 시간 70분. 시간이 끝나면 자동 제출됩니다.",
  viewPlus: "Plus 보기", plusDialogTitle: "Plus 요금제가 필요합니다", plusRequired: "이 세트는 Plus 이용 기간에 응시할 수 있습니다.", round: "세트",
  start: "풀기 시작", loading: "불러오는 중…", retry: "다시 시도", empty: "아직 공개된 모의고사가 없습니다.",
  history: "최근 응시 기록", noHistory: "최근 응시 기록이 없습니다.", resume: "이어풀기", result: "결과 보기", inProgress: "진행 중", submitted: "제출 완료",
  latestScore: "내 최근 점수", submittedOn: "제출일",
  back: "모의고사 목록", answered: "답한 문항", previous: "이전", next: "다음", submit: "답안 제출", submitting: "제출 중…",
  allQuestions: "전체 문제", currentQuestion: "현재 문항", questionNavigation: "문항 이동", remainingTime: "남은 시간", viewPassage: "지문 보기", close: "닫기",
  saveFailed: "저장하지 못했습니다. 선택이 되돌려졌습니다. 답안을 다시 선택해 주세요.",
  questionChanged: "문항이 수정되어 최신 내용으로 다시 열었습니다. 내용을 확인하고 답을 선택해 주세요.",
  correctRate: "전체 정답률", responseCount: "응답 수", difficulty: "문항군 내 1PL 난이도", noResponses: "응답 없음",
  saveHint: "선택한 답안은 자동 저장됩니다. 제출 후 정답과 해설을 확인할 수 있습니다.",
  audioHint: "음원은 자유롭게 재생·일시정지·반복할 수 있습니다.", audioError: "음원을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.",
  audioTimedHint: "실전에서는 재생·일시정지·탐색·반복을 조작할 수 없습니다. 음원 재생이 끝나면 문항을 이동할 수 있습니다.",
  audioCountdown: "3초 후 음원이 자동 재생됩니다.", audioLoading: "음원을 준비하고 있습니다…", audioPlaying: "음원 재생 중", audioEnded: "음원 재생이 끝났습니다.", audioUsed: "이미 재생한 음원입니다. 실전에서는 다시 들을 수 없습니다.",
  audioBlocked: "브라우저가 자동 재생을 차단했습니다. 버튼을 눌러 음원을 시작해 주세요.", audioStart: "음원 시작",
  audioTime: "음원 재생", audioTimeHint: "경과 시간 / 전체 길이",
  confirm: "답안을 제출할까요? 제출 후에는 수정할 수 없습니다.", unanswered: "미응답 문항", cancel: "계속 풀기",
  exitTitle: "시험을 종료하고 나가시겠습니까?", exitWarning: "지금까지 저장된 답안으로 채점됩니다. 종료 후에는 이 시험을 이어서 풀 수 없습니다.", exitConfirm: "시험 종료하고 나가기", endAndReview: "종료하고 결과 보기",
  practiceExitTitle: "정말 나가시겠습니까?", practiceExitWarning: "답안은 저장됩니다. 나중에 이어서 풀 수 있습니다.", practiceExitConfirm: "나가기",
  expired: "시험 시간이 종료되었습니다. 저장된 답안을 제출합니다.", submitFailed: "제출 결과를 확인하지 못했습니다. 다시 시도하면 안전하게 결과를 확인할 수 있습니다.",
  score: "점수", correct: "정답", review: "문항별 해설", all: "전체 문항", wrongOnly: "오답·미응답", noWrong: "모든 문항을 맞혔습니다!",
  yourAnswer: "내 답안", noAnswer: "미응답", explanation: "해설", transcript: "듣기 대본", group: "공통 지문", choice: "선택지", material: "문제 자료", timedOut: "시간 종료로 제출되었습니다.",
  error: "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", unavailable: "모의고사를 준비 중입니다. 잠시 후 다시 확인해 주세요.",
  notFound: "이 응시 기록에 접근할 수 없습니다. 응시한 계정 또는 브라우저 세션을 확인해 주세요.", loginRequired: "모의고사는 로그인 후 이용할 수 있습니다.", notReady: "이 세트의 문제 또는 미디어를 준비 중입니다. 다른 세트를 선택해 주세요.", rateLimited: "응시 시작 요청이 많습니다. 잠시 후 다시 시도해 주세요.",
};
type Copy = { [K in keyof typeof ko]: string };
export const pbtContent: Record<Language, Copy> = {
  ko,
  en: {
    title: "Practice at your pace. Prepare for test day.", intro: "Choose a section and mode. Each set has 50 questions worth 100 points.",
    reading: "Reading", listening: "Listening", practice: "Practice", timed: "Timed", unlimited: "No time limit",
    practiceHint: "Take your time and work at your own pace.", timedHint: "Reading: 70 min. Answers submit when time runs out.",
    viewPlus: "View Plus", plusDialogTitle: "Plus plan required", plusRequired: "This set requires an active Plus pass.", round: "Set", start: "Start test", loading: "Loading…", retry: "Try again", empty: "No mock tests are published yet.",
    history: "Recent attempts", noHistory: "Start your first mock test.", resume: "Continue", result: "View results", inProgress: "In progress", submitted: "Submitted",
    latestScore: "My latest score", submittedOn: "Submitted on",
    back: "All mock tests", answered: "Answered", previous: "Previous", next: "Next", submit: "Submit answers", submitting: "Submitting…",
    allQuestions: "All questions", currentQuestion: "Current question", questionNavigation: "Question navigation", remainingTime: "Time left", viewPassage: "View passage", close: "Close",
    saveFailed: "Could not save. Your selection was reverted. Please select your answer again.", saveHint: "Answers save automatically. Answers and explanations appear after submission.",
    questionChanged: "This question has been updated. Review the new version and choose your answer again.",
    correctRate: "Overall correct rate", responseCount: "Responses", difficulty: "1PL difficulty within this group", noResponses: "No responses",
    audioHint: "You can replay, pause and seek freely.", audioError: "Could not load audio. Check your connection and try again.",
    exitTitle: "End the test and leave?", exitWarning: "Your saved answers will be graded. You cannot continue this attempt after ending it.", exitConfirm: "End test and leave", endAndReview: "End test and view results",
    practiceExitTitle: "Leave this test?", practiceExitWarning: "Your answers are saved. You can continue later.", practiceExitConfirm: "Leave",
    audioTimedHint: "Playback, pause, seeking and replay controls are unavailable in timed mode. You can change questions after the audio ends.",
    audioCountdown: "Audio starts automatically in 3 seconds.", audioLoading: "Preparing audio…", audioPlaying: "Audio playing", audioEnded: "Audio finished.", audioUsed: "This audio has already played. Replay is unavailable in timed mode.",
    audioBlocked: "Your browser blocked autoplay. Press the button to start the audio.", audioStart: "Start audio",
    audioTime: "Audio playback", audioTimeHint: "Elapsed time / total duration",
    confirm: "Submit your answers? You cannot change them afterwards.", unanswered: "Unanswered", cancel: "Keep working", expired: "Time is up. Submitting saved answers.", submitFailed: "Submission could not be confirmed. Retry safely to check your result.",
    score: "Score", correct: "Correct", review: "Question review", all: "All questions", wrongOnly: "Incorrect & unanswered", noWrong: "You answered every question correctly!",
    yourAnswer: "Your answer", noAnswer: "Unanswered", explanation: "Explanation", transcript: "Listening transcript", group: "Shared passage", choice: "Option", material: "Question material", timedOut: "Submitted when time ran out.",
    error: "Could not process the request. Please try again.", unavailable: "Mock tests are being prepared. Please check again soon.", notFound: "This attempt is unavailable. Check the account or browser session you used.", loginRequired: "Sign in to access this set.", notReady: "Questions or media for this set are not ready. Please choose another set.", rateLimited: "Too many test starts. Please try again later.",
  },
  id: {
    title: "Berlatih sesuai ritmemu. Bersiap untuk ujian.", intro: "Pilih bidang dan mode. Setiap set berisi 50 soal dengan nilai maksimal 100.",
    reading: "Membaca", listening: "Menyimak", practice: "Latihan", timed: "Simulasi", unlimited: "Tanpa batas waktu",
    practiceHint: "Pahami dan kerjakan soal dengan tenang.", timedHint: "Membaca: 70 menit. Jawaban dikirim saat waktu habis.",
    viewPlus: "Lihat Plus", plusDialogTitle: "Paket Plus diperlukan", plusRequired: "Set ini memerlukan paket Plus yang aktif.", round: "Set", start: "Mulai ujian", loading: "Memuat…", retry: "Coba lagi", empty: "Belum ada simulasi yang dipublikasikan.",
    history: "Riwayat terbaru", noHistory: "Mulai simulasi pertama Anda.", resume: "Lanjutkan", result: "Lihat hasil", inProgress: "Sedang berlangsung", submitted: "Terkirim",
    latestScore: "Nilai terakhir saya", submittedOn: "Tanggal pengiriman",
    back: "Daftar simulasi", answered: "Terjawab", previous: "Sebelumnya", next: "Berikutnya", submit: "Kirim jawaban", submitting: "Mengirim…",
    allQuestions: "Semua soal", currentQuestion: "Soal saat ini", questionNavigation: "Navigasi soal", remainingTime: "Sisa waktu", viewPassage: "Lihat teks", close: "Tutup",
    saveFailed: "Gagal menyimpan. Pilihan dibatalkan. Silakan pilih kembali jawaban Anda.", saveHint: "Jawaban disimpan otomatis. Kunci dan pembahasan tersedia setelah dikirim.",
    questionChanged: "Soal ini telah diperbarui. Baca versi terbaru dan pilih kembali jawaban Anda.",
    correctRate: "Persentase jawaban benar", responseCount: "Jumlah respons", difficulty: "Tingkat kesulitan 1PL dalam kelompok soal ini", noResponses: "Belum ada respons",
    audioHint: "Audio dapat diulang, dijeda, dan diputar bebas.", audioError: "Audio gagal dimuat. Periksa koneksi lalu coba lagi.",
    exitTitle: "Akhiri ujian dan keluar?", exitWarning: "Jawaban yang tersimpan akan dinilai. Ujian ini tidak dapat dilanjutkan setelah diakhiri.", exitConfirm: "Akhiri ujian dan keluar", endAndReview: "Akhiri ujian dan lihat hasil",
    practiceExitTitle: "Keluar dari ujian ini?", practiceExitWarning: "Jawaban Anda tersimpan. Anda dapat melanjutkannya nanti.", practiceExitConfirm: "Keluar",
    audioTimedHint: "Kontrol putar, jeda, geser, dan ulang tidak tersedia dalam mode simulasi. Anda dapat berpindah soal setelah audio selesai.",
    audioCountdown: "Audio akan diputar otomatis dalam 3 detik.", audioLoading: "Menyiapkan audio…", audioPlaying: "Audio sedang diputar", audioEnded: "Audio selesai diputar.", audioUsed: "Audio ini sudah diputar. Pemutaran ulang tidak tersedia dalam mode simulasi.",
    audioBlocked: "Browser memblokir pemutaran otomatis. Tekan tombol untuk memulai audio.", audioStart: "Mulai audio",
    audioTime: "Pemutaran audio", audioTimeHint: "Waktu berlalu / durasi total",
    confirm: "Kirim jawaban? Jawaban tidak dapat diubah setelah dikirim.", unanswered: "Belum dijawab", cancel: "Lanjut mengerjakan", expired: "Waktu habis. Mengirim jawaban tersimpan.", submitFailed: "Pengiriman belum dapat dikonfirmasi. Coba lagi untuk memeriksa hasil dengan aman.",
    score: "Nilai", correct: "Benar", review: "Pembahasan soal", all: "Semua soal", wrongOnly: "Salah & belum dijawab", noWrong: "Semua jawaban Anda benar!",
    yourAnswer: "Jawaban Anda", noAnswer: "Belum dijawab", explanation: "Pembahasan", transcript: "Transkrip audio", group: "Teks bersama", choice: "Pilihan", material: "Materi soal", timedOut: "Dikirim saat waktu habis.",
    error: "Permintaan gagal diproses. Silakan coba lagi.", unavailable: "Simulasi sedang disiapkan. Silakan periksa kembali nanti.", notFound: "Riwayat ini tidak dapat diakses. Periksa akun atau sesi browser yang digunakan.", loginRequired: "Masuk untuk mengakses set ini.", notReady: "Soal atau media set ini belum siap. Silakan pilih set lain.", rateLimited: "Terlalu banyak permintaan mulai ujian. Coba lagi nanti.",
  },
  zh: {
    title: "PBT 模拟考试", intro: "请选择科目和考试模式。每套试题共 50 题，满分 100 分。",
    reading: "阅读", listening: "听力", practice: "练习", timed: "限时模拟", unlimited: "不限时",
    practiceHint: "按自己的节奏思考和答题。", timedHint: "阅读限时 70 分钟，时间到后自动交卷。",
    viewPlus: "查看 Plus", plusDialogTitle: "需要 Plus 套餐", plusRequired: "请在 Plus 套餐有效期内作答本套试题。", round: "套题",
    start: "开始答题", loading: "加载中…", retry: "重试", empty: "暂无已发布的模拟考试。",
    history: "最近的考试记录", noHistory: "暂无考试记录。", resume: "继续答题", result: "查看结果", inProgress: "进行中", submitted: "已提交",
    latestScore: "我的最近得分", submittedOn: "提交日期",
    back: "模拟考试列表", answered: "已答题数", previous: "上一题", next: "下一题", submit: "交卷", submitting: "提交中…",
    allQuestions: "全部试题", currentQuestion: "当前试题", questionNavigation: "切换试题", remainingTime: "剩余时间", viewPassage: "查看原文", close: "关闭",
    saveFailed: "保存失败，已撤销本次选择。请重新选择答案。", saveHint: "答案会自动保存。交卷后可查看正确答案和解析。",
    questionChanged: "试题已更新，请查看最新内容并重新选择答案。",
    correctRate: "总体正确率", responseCount: "作答次数", difficulty: "题组内 1PL 难度", noResponses: "暂无作答",
    audioHint: "可以随时播放、暂停、拖动进度条或重听。", audioError: "无法加载音频，请检查网络连接后重试。",
    audioTimedHint: "限时模式下无法手动播放、暂停、跳转或重听。音频播放完毕后可切换试题。",
    audioCountdown: "音频将在 3 秒后自动播放。", audioLoading: "正在准备音频…", audioPlaying: "正在播放", audioEnded: "音频播放完毕。", audioUsed: "这段音频已播放，限时模式下无法重听。",
    audioBlocked: "浏览器已阻止自动播放。请点击按钮播放音频。", audioStart: "播放音频",
    audioTime: "音频播放", audioTimeHint: "已播放时间 / 总时长",
    confirm: "确定交卷吗？交卷后无法修改答案。", unanswered: "未答题数", cancel: "继续答题",
    exitTitle: "确定结束考试并退出吗？", exitWarning: "系统将根据已保存的答案评分。考试结束后无法继续本次作答。", exitConfirm: "结束考试并退出", endAndReview: "结束考试并查看结果",
    practiceExitTitle: "确定退出练习吗？", practiceExitWarning: "答案会保留，稍后可继续作答。", practiceExitConfirm: "退出",
    expired: "考试时间已到，正在提交已保存的答案。", submitFailed: "暂时无法确认提交结果，请重试以查看结果。",
    score: "得分", correct: "正确答案", review: "逐题解析", all: "全部试题", wrongOnly: "错题和未答题", noWrong: "全部答对了！",
    yourAnswer: "我的答案", noAnswer: "未作答", explanation: "解析", transcript: "听力原文", group: "共用材料", choice: "选项", material: "试题材料", timedOut: "考试时间已到，系统已自动交卷。",
    error: "无法处理请求，请稍后重试。", unavailable: "模拟考试正在准备中，请稍后再来。",
    notFound: "无法访问本次考试记录。请确认使用的是考试时的账号或浏览器会话。", loginRequired: "请登录后参加模拟考试。", notReady: "本套试题或媒体文件正在准备中，请选择其他套题。", rateLimited: "开始考试的请求过多，请稍后重试。",
  },
  vi: {
    title: "Thi thử PBT", intro: "Chọn kỹ năng và chế độ thi. Mỗi đề có 50 câu, tổng điểm tối đa là 100.",
    reading: "Đọc", listening: "Nghe", practice: "Luyện tập", timed: "Thi thử", unlimited: "Không giới hạn thời gian",
    practiceHint: "Bạn có thể suy nghĩ và làm bài theo tốc độ của mình.", timedHint: "Phần đọc có 70 phút. Bài sẽ được nộp tự động khi hết giờ.",
    viewPlus: "Xem gói Plus", plusDialogTitle: "Cần có gói Plus", plusRequired: "Bạn cần có gói Plus còn hiệu lực để làm đề này.", round: "Đề",
    start: "Bắt đầu", loading: "Đang tải…", retry: "Thử lại", empty: "Chưa có đề thi thử nào được công bố.",
    history: "Lịch sử thi gần đây", noHistory: "Gần đây bạn chưa làm bài thi nào.", resume: "Làm tiếp", result: "Xem kết quả", inProgress: "Đang làm", submitted: "Đã nộp",
    latestScore: "Điểm gần nhất", submittedOn: "Ngày nộp",
    back: "Danh sách đề thi", answered: "Đã trả lời", previous: "Câu trước", next: "Câu sau", submit: "Nộp bài", submitting: "Đang nộp…",
    allQuestions: "Tất cả câu hỏi", currentQuestion: "Câu hiện tại", questionNavigation: "Chuyển câu hỏi", remainingTime: "Thời gian còn lại", viewPassage: "Xem đoạn văn", close: "Đóng",
    saveFailed: "Không lưu được nên lựa chọn vừa rồi đã bị hủy. Vui lòng chọn lại đáp án.", saveHint: "Câu trả lời được lưu tự động. Bạn có thể xem đáp án và lời giải sau khi nộp bài.",
    questionChanged: "Câu hỏi đã được cập nhật. Hãy xem lại nội dung mới và chọn lại đáp án.",
    correctRate: "Tỷ lệ trả lời đúng chung", responseCount: "Số lượt trả lời", difficulty: "Độ khó theo mô hình 1PL trong nhóm câu hỏi", noResponses: "Chưa có câu trả lời",
    audioHint: "Bạn có thể phát, tạm dừng, tua và nghe lại tùy ý.", audioError: "Không tải được âm thanh. Hãy kiểm tra kết nối và thử lại.",
    audioTimedHint: "Ở chế độ thi thử, bạn không thể tự phát, tạm dừng, tua hoặc nghe lại. Bạn có thể chuyển câu hỏi khi đoạn nghe kết thúc.",
    audioCountdown: "Đoạn nghe sẽ tự phát sau 3 giây.", audioLoading: "Đang chuẩn bị âm thanh…", audioPlaying: "Đang phát", audioEnded: "Đã phát xong.", audioUsed: "Đoạn này đã được phát. Bạn không thể nghe lại ở chế độ thi thử.",
    audioBlocked: "Trình duyệt đã chặn tính năng tự phát. Nhấn nút để bắt đầu nghe.", audioStart: "Bắt đầu nghe",
    audioTime: "Phát âm thanh", audioTimeHint: "Thời gian đã phát / Tổng thời lượng",
    confirm: "Bạn muốn nộp bài? Sau khi nộp, bạn không thể thay đổi câu trả lời.", unanswered: "Chưa trả lời", cancel: "Làm tiếp",
    exitTitle: "Kết thúc bài thi và thoát?", exitWarning: "Bài thi sẽ được chấm dựa trên các câu trả lời đã lưu. Bạn không thể làm tiếp bài thi này sau khi kết thúc.", exitConfirm: "Kết thúc và thoát", endAndReview: "Kết thúc và xem kết quả",
    practiceExitTitle: "Bạn muốn thoát?", practiceExitWarning: "Câu trả lời sẽ được lưu để bạn có thể làm tiếp sau.", practiceExitConfirm: "Thoát",
    expired: "Đã hết giờ. Đang nộp các câu trả lời đã lưu.", submitFailed: "Chưa xác nhận được kết quả nộp bài. Bạn có thể thử lại để kiểm tra kết quả.",
    score: "Điểm", correct: "Đáp án đúng", review: "Lời giải từng câu", all: "Tất cả câu hỏi", wrongOnly: "Sai hoặc bỏ trống", noWrong: "Bạn đã trả lời đúng tất cả các câu!",
    yourAnswer: "Câu trả lời của bạn", noAnswer: "Chưa trả lời", explanation: "Lời giải", transcript: "Nội dung bài nghe", group: "Đoạn văn chung", choice: "Lựa chọn", material: "Tư liệu cho câu hỏi", timedOut: "Bài đã được nộp khi hết giờ.",
    error: "Không xử lý được yêu cầu. Vui lòng thử lại sau.", unavailable: "Đề thi thử đang được chuẩn bị. Vui lòng quay lại sau.",
    notFound: "Không truy cập được bài thi này. Hãy kiểm tra tài khoản hoặc phiên trình duyệt bạn đã dùng để làm bài.", loginRequired: "Đăng nhập để thi thử.", notReady: "Câu hỏi hoặc tệp đa phương tiện của đề này chưa sẵn sàng. Vui lòng chọn đề khác.", rateLimited: "Có quá nhiều yêu cầu bắt đầu thi. Vui lòng thử lại sau.",
  },
};

export const ibtTimedHints: Record<Language, Record<"reading" | "listening", string>> = {
  ko: {
    reading: "제한 시간 40분. 시간이 끝나면 자동 제출됩니다.",
    listening: "음원 재생 후 풀이 시간이 끝나면 다음 지문으로 이동합니다. 마지막 지문 후 자동 제출됩니다.",
  },
  en: {
    reading: "Time limit: 40 minutes. Answers submit automatically when time runs out.",
    listening: "After audio playback, each passage advances when its answer time ends. The test submits after the final passage.",
  },
  id: {
    reading: "Batas waktu 40 menit. Jawaban dikirim otomatis saat waktu habis.",
    listening: "Setelah audio diputar, ujian beralih ke teks berikutnya saat waktu menjawab habis. Jawaban dikirim otomatis setelah teks terakhir.",
  },
  zh: {
    reading: "限时 40 分钟，时间到后自动交卷。",
    listening: "每段音频播放完毕后开始计时答题。答题时间结束后进入下一段，最后一段结束后自动交卷。",
  },
  vi: {
    reading: "Thời gian làm bài là 40 phút. Bài sẽ được nộp tự động khi hết giờ.",
    listening: "Sau khi phát xong mỗi đoạn nghe, bạn có thời gian trả lời. Khi hết giờ, hệ thống sẽ chuyển sang đoạn tiếp theo và tự nộp bài sau đoạn cuối.",
  },
};

const ibtCopy: Record<Language, Pick<Copy, "title" | "intro" | "timedHint" | "score">> = {
  ko: {
    title: "IBT 모의고사",
    intro: "영역과 응시 방식을 선택하세요. 한 세트는 30문항이며, 모의고사 점수는 정답률을 100점으로 환산합니다.",
    timedHint: ibtTimedHints.ko.reading,
    score: "모의고사 환산 점수",
  },
  en: {
    title: "IBT Mock Test",
    intro: "Choose a section and mode. Each set has 30 questions. Mock scores convert your accuracy to a 100-point scale.",
    timedHint: ibtTimedHints.en.reading,
    score: "Converted mock score",
  },
  id: {
    title: "Simulasi IBT",
    intro: "Pilih bidang dan mode. Setiap set berisi 30 soal. Nilai simulasi dikonversi dari persentase jawaban benar ke skala 100.",
    timedHint: ibtTimedHints.id.reading,
    score: "Nilai konversi simulasi",
  },
  zh: {
    title: "IBT 模拟考试",
    intro: "请选择科目和考试模式。每套试题共 30 题，模拟考试得分按正确率换算为百分制。",
    timedHint: ibtTimedHints.zh.reading,
    score: "模拟考试换算分数",
  },
  vi: {
    title: "Thi thử IBT",
    intro: "Chọn kỹ năng và chế độ thi. Mỗi đề có 30 câu. Điểm thi thử được quy đổi từ tỷ lệ trả lời đúng sang thang điểm 100.",
    timedHint: ibtTimedHints.vi.reading,
    score: "Điểm thi thử quy đổi",
  },
};

export function examCopy(language: Language, examFormat: ExamFormat): Copy {
  return examFormat === "ibt" ? { ...pbtContent[language], ...ibtCopy[language] } : pbtContent[language];
}

export function pbtErrorMessage(error: unknown, t: Copy) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "";
  if (code === "plus_required") return t.plusRequired;
  if (code === "login_required") return t.loginRequired;
  if (code === "not_found") return t.notFound;
  if (code === "exam_not_ready") return t.notReady;
  if (code === "pbt_unavailable" || code === "ibt_unavailable") return t.unavailable;
  if (code === "rate_limited") return t.rateLimited;
  return t.error;
}
