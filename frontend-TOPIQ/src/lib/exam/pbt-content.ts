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
