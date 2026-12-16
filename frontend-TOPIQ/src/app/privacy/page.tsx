import { seoMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-content";
import PolicyDocument from "@/components/PolicyDocument";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import "../open-source-licenses/licenses.css";

export const generateMetadata = () => seoMetadata("/privacy", seoCopy.privacy);

const retentionLaw = "https://www.law.go.kr/LSW/lsLawLinkInfo.do?chrClsCd=010202&lsJoLnkSeq=900619372";
const privacyPortal = "https://www.privacy.go.kr/";

const copy = {
  ko: {
    intro: "TOPIQ에서 계정을 만들거나 모의시험, AI 쓰기 튜터, 크레딧을 이용할 때 어떤 정보가 쓰이는지 안내합니다.",
    sections: [
      { title: "가입과 로그인", paragraphs: [
        "TOPIQ는 계정 생성과 본인 확인에 이메일 주소와 닉네임을 사용합니다. 비밀번호로 가입하면 비밀번호를 해시값으로 저장합니다. Google로 로그인하면 Google이 확인한 이메일 주소와 계정 식별자를 받아 TOPIQ 계정에 연결합니다.",
        "인증 메일은 Brevo를 통해 보냅니다. Brevo에는 수신 주소와 인증 링크가 포함된 메일 내용이 전달됩니다. 인증 링크는 15분 동안 유효합니다.",
      ] },
      { title: "학습 설문과 모의시험", paragraphs: [
        "가입 설문에서는 동의를 받아 국적, 출생연도, TOPIK 응시 목적, 한국어 학습 기간, 응시 경험, 현재·목표 급수를 계정에 연결합니다. 학습자의 배경과 설문 응답을 분석하며 동의한 시점과 문구의 버전도 기록합니다.",
        "PBT·IBT 모의시험에서는 응시한 시험, 답안, 응시 시각과 점수를 기록해 결과와 이력을 보여줍니다. 이전에 비회원으로 응시한 기록은 당시 브라우저 세션에 연결됩니다. 결과 설문을 제출하면 동의를 받아 이메일, 별점과 학습 설문 응답을 처리합니다. 결과 메일 발송 시 Brevo에 수신 주소와 시험명, 결과 링크가 전달됩니다.",
        "TOPIQ는 읽기·듣기 레벨 테스트와 PBT 읽기·듣기 1회의 답안(이전 응시 포함)을 바탕으로 영역별 실력과 TOPIK 급수 범위를 추정하고 연습 난이도를 추천합니다. 회원의 진단 답안과 레벨은 계정에 연결해 회원 탈퇴 시까지 보관합니다.",
        "비회원의 진단 답안은 현재 브라우저의 세션에 연결되며 진단 시작 후 24시간 동안 유효합니다. 그 안에 같은 브라우저에서 로그인하거나 가입해 결과를 확인하면 회원 계정의 진단 기록과 연결할 수 있습니다. 기존 진단 기록이 있는 회원에게는 이번 결과를 별도로 보여줍니다.",
      ] },
      { title: "AI 쓰기 평가", paragraphs: [
        "평가를 요청하면 제출한 답안과 평가 결과를 계정의 쓰기 이력에 저장합니다. AI 평가에 필요한 문제와 답안, 평가 지침, 피드백 언어 및 요청 식별자를 외부 AI 서비스를 통해 전달합니다. 답안에 이름이나 연락처를 적으면 해당 내용도 함께 전송됩니다.",
      ] },
      { title: "내부 통계와 제품 개선", paragraphs: [
        "TOPIQ는 설문 응답과 제출한 답안을 수집 목적과 동의 범위에서 내부 통계와 학습 기능 개선에 활용합니다. 운영자는 학습 기록과 결제 기록을 조회할 수 있습니다. 설문과 답안은 광고·마케팅에 사용하지 않으며 학교나 제휴사에 제공하지 않습니다.",
      ] },
      { title: "크레딧과 결제", paragraphs: [
        "TOPIQ는 잔액을 계산하고 결제 내역을 확인할 수 있도록 크레딧 지급·예약·사용 내역, 구매 금액과 통화, 구독·결제 상태, Stripe 고객·결제·구독·청구서 식별자를 기록합니다. 구매 시 결제 수단 정보는 Stripe 결제 화면에 입력합니다.",
      ] },
      { title: "쿠키와 브라우저 저장소", paragraphs: [
        "TOPIQ는 로그인 상태를 유지하고 기존 비회원 응시 기록을 식별하는 세션 쿠키, 요청 위조를 방지하는 보안 쿠키를 사용합니다. 선택한 언어는 브라우저에 저장하고, 듣기 재생 상태 등 일부 진행 정보는 현재 탭에 보관합니다. 페이지를 열면 Google 태그 스크립트를 불러오며 이 과정에서 접속 IP 주소 등 요청 정보가 Google에 전달될 수 있습니다.",
        "브라우저 설정에서 쿠키를 차단하거나 사이트 데이터를 삭제할 수 있습니다. 삭제하면 비회원 응시 이력에 접근하기 어려울 수 있고, 필수 쿠키를 차단하면 로그인 등 일부 기능이 제한됩니다.",
      ] },
      { title: "보유기간과 파기", paragraphs: [
        "회원의 계정·가입 설문, 모의시험 답안·점수·결과 설문, AI 쓰기 답안·평가 결과의 보유 기준은 회원 탈퇴 시까지입니다. 비회원의 응시 기록과 결과 발송용 이메일에는 별도의 보유기간이 필요하며 현재 확인 중입니다.",
        "처리 목적을 달성하거나 보유기간이 끝난 개인정보는 관계 법령에 따른 보존 의무가 있는 경우를 제외하고 파기 대상입니다. 인증·결과 링크의 유효기간과 서버에 저장한 기록의 보유기간은 별개입니다.",
        "국내 전자상거래법령이 적용되는 거래에서는 계약·청약철회 기록과 대금 결제·서비스 공급 기록의 법정 보존기간은 각각 5년이며, 소비자 불만·분쟁 처리 기록은 3년입니다.",
      ], link: { href: retentionLaw, label: "전자상거래법 시행령 제6조" } },
      { title: "이용자의 권리와 문의", paragraphs: [
        "이용자 또는 법정대리인은 위 문의 이메일로 개인정보 열람, 정정·삭제, 처리정지, 동의 철회 또는 탈퇴를 요청할 수 있습니다. 운영자는 이메일로 본인을 확인한 후 요청을 처리합니다. 외부 상담이나 분쟁조정 절차는 개인정보 포털에서 확인할 수 있습니다.",
      ], link: { href: privacyPortal, label: "개인정보 포털" } },
    ],
  },
  en: {
    intro: "This policy explains how TOPIQ uses information when you create an account, take a mock exam, submit writing for AI feedback or use credits.",
    sections: [
      { title: "Accounts and sign-in", paragraphs: [
        "TOPIQ uses your email address and nickname to create and identify your account. If you register with a password, TOPIQ stores a password hash. If you sign in with Google, TOPIQ receives your verified email address and Google account identifier to link your accounts.",
        "Brevo sends verification emails. It receives the recipient address and the message containing the verification link. The link is valid for 15 minutes.",
      ] },
      { title: "Learner surveys and mock exams", paragraphs: [
        "With your consent, the sign-up survey links your nationality, year of birth, reasons for taking TOPIK, length of Korean study, exam experience, and current and target levels to your account. TOPIQ uses these responses to understand learners and records when you agreed and which consent text you saw.",
        "For PBT and IBT mock exams, TOPIQ records the exam, answers, attempt times and scores to display your results and history. Past guest attempts are linked to the browser session used for the exam. If you submit the results survey, TOPIQ processes your email, rating and learner responses with your consent. To email results, Brevo receives your address, the exam title and the results link.",
        "TOPIQ uses answers from the level test and PBT Set 1 for reading and listening, including past attempts, to estimate each skill and a possible TOPIK grade range and recommend practice difficulty. We keep your assessment answers and levels linked to your account until you close it.",
        "Guest answers are linked to your browser session and are valid for 24 hours from the start of the check. Signing in or creating an account in that browser to see your results can link the answers to your account. If you already have a check on your account, we show the guest result separately.",
      ] },
      { title: "AI writing feedback", paragraphs: [
        "When you request feedback, TOPIQ saves the submitted answer and evaluation in your writing history. For AI evaluation, TOPIQ sends the question, answer, grading instructions, feedback language and request identifier through an external AI service. A name or contact detail you include in an answer is sent with it.",
      ] },
      { title: "Internal statistics and product improvement", paragraphs: [
        "TOPIQ uses survey responses and submitted answers for internal statistics and to improve learning features within the purposes of collection and the scope of consent. TOPIQ operators can access learning and payment records. TOPIQ does not use survey responses or answers for advertising or marketing, or share them with schools or business partners.",
      ] },
      { title: "Credits and payments", paragraphs: [
        "To calculate your balance and show your payment history, TOPIQ records credit grants, reservations and spending, purchase amounts, currencies, subscription and payment status, and Stripe customer, checkout, subscription and invoice identifiers. You enter payment method details on Stripe’s checkout page.",
      ] },
      { title: "Cookies and browser storage", paragraphs: [
        "TOPIQ uses session cookies for sign-in and access to past guest attempts, and a security cookie to protect requests. Your browser stores your language preference. Some progress, such as listening playback, is stored in the current tab. Pages load a Google tag script, which may send request information such as your IP address to Google.",
        "You can block cookies or clear site data in your browser settings. Clearing data can remove access to guest exam history. Blocking essential cookies can prevent sign-in and other features from working.",
      ] },
      { title: "Retention and deletion", paragraphs: [
        "TOPIQ’s retention period for member accounts, sign-up surveys, mock exam answers, scores and results surveys, and AI writing submissions and evaluations runs until account closure. The retention period for guest exam records and results email addresses is under review.",
        "Personal data is due for deletion when its purpose has been fulfilled or its retention period ends, unless the law requires continued retention. A verification or results link can expire while the underlying record is still retained.",
        "For transactions covered by Korean e-commerce law, the statutory periods are five years for contract and withdrawal records, five years for payment and supply records, and three years for consumer complaint and dispute records.",
      ], link: { href: retentionLaw, label: "Article 6 of the Korean e-commerce Enforcement Decree (Korean)" } },
      { title: "Your rights and how to get help", paragraphs: [
        "You or your legal representative can use the contact email above to request access, correction, deletion, suspension of processing or account closure, or to withdraw consent. The operator verifies your identity by email before processing your request. The Korean Privacy Portal explains how to seek independent advice or mediation.",
      ], link: { href: privacyPortal, label: "Korean Privacy Portal" } },
    ],
  },
  id: {
    intro: "Kebijakan ini menjelaskan penggunaan data saat kamu membuat akun TOPIQ, mengikuti simulasi ujian, meminta evaluasi tulisan dengan AI, atau menggunakan kredit.",
    sections: [
      { title: "Akun dan proses masuk", paragraphs: [
        "TOPIQ menggunakan alamat email dan nama panggilan untuk membuat dan mengenali akunmu. Jika kamu mendaftar dengan kata sandi, TOPIQ menyimpan nilai hash kata sandi. Jika kamu masuk dengan Google, TOPIQ menerima email terverifikasi dan pengenal akun Google untuk menghubungkan akunmu.",
        "Brevo mengirim email verifikasi. Brevo menerima alamat penerima dan isi pesan yang memuat tautan verifikasi. Tautan tersebut berlaku selama 15 menit.",
      ] },
      { title: "Survei pelajar dan simulasi ujian", paragraphs: [
        "Dengan persetujuanmu, survei pendaftaran mengaitkan kewarganegaraan, tahun lahir, tujuan mengikuti TOPIK, lama belajar bahasa Korea, pengalaman ujian, serta level saat ini dan target dengan akunmu. TOPIQ menganalisis jawaban untuk memahami latar belakang pelajar serta mencatat waktu dan versi persetujuan.",
        "Dalam simulasi PBT dan IBT, TOPIQ mencatat ujian, jawaban, waktu pengerjaan, dan nilai untuk menampilkan hasil dan riwayat. Riwayat ujian tamu sebelumnya terhubung ke sesi browser yang digunakan saat ujian. Jika kamu mengirim survei hasil, TOPIQ memproses email, penilaian, dan jawaban survei dengan persetujuanmu. Untuk mengirim hasil melalui email, Brevo menerima alamat penerima, judul ujian, dan tautan hasil.",
        "TOPIQ menggunakan jawaban tes level dan Set 1 PBT untuk membaca dan menyimak, termasuk sesi sebelumnya, untuk memperkirakan tiap keterampilan dan rentang tingkat TOPIK serta menyarankan tingkat kesulitan latihan. Jawaban tes dan level tersimpan di akunmu hingga akun ditutup.",
        "Jawaban tamu terhubung ke sesi browser dan berlaku selama 24 jam sejak tes dimulai. Jika kamu masuk atau mendaftar di browser yang sama untuk melihat hasil, jawaban dapat dihubungkan ke akunmu. Jika akunmu sudah memiliki riwayat tes, hasil tes tamu ditampilkan secara terpisah.",
      ] },
      { title: "Evaluasi tulisan dengan AI", paragraphs: [
        "Saat kamu meminta evaluasi, TOPIQ menyimpan jawaban dan hasil evaluasi di riwayat tulisanmu. Untuk evaluasi AI, TOPIQ mengirim soal, jawaban, panduan penilaian, bahasa umpan balik, dan pengenal permintaan melalui layanan AI eksternal. Nama atau informasi kontak yang kamu tulis di dalam jawaban akan ikut terkirim.",
      ] },
      { title: "Statistik internal dan perbaikan produk", paragraphs: [
        "TOPIQ menggunakan jawaban survei dan jawaban yang dikirim untuk statistik internal serta perbaikan fitur belajar sesuai tujuan pengumpulan dan lingkup persetujuan. Pengelola TOPIQ dapat mengakses riwayat belajar dan pembayaran. Jawaban survei dan jawaban latihan tidak digunakan untuk iklan atau pemasaran dan tidak dibagikan kepada sekolah atau mitra bisnis.",
      ] },
      { title: "Kredit dan pembayaran", paragraphs: [
        "Untuk menghitung saldo dan menampilkan riwayat pembayaran, TOPIQ mencatat pemberian, pencadangan dan penggunaan kredit, jumlah dan mata uang pembelian, status langganan dan pembayaran, serta pengenal pelanggan, sesi pembayaran, langganan, dan faktur Stripe. Kamu memasukkan informasi metode pembayaran di halaman pembayaran Stripe.",
      ] },
      { title: "Cookie dan penyimpanan browser", paragraphs: [
        "TOPIQ menggunakan cookie sesi untuk login dan akses ke riwayat ujian tamu sebelumnya serta cookie keamanan untuk melindungi permintaan. Browser menyimpan pilihan bahasa. Sebagian progres, seperti pemutaran audio, tersimpan di tab yang sedang digunakan. Halaman memuat skrip tag Google sehingga informasi permintaan, seperti alamat IP, dapat terkirim ke Google.",
        "Kamu dapat memblokir cookie atau menghapus data situs melalui pengaturan browser. Jika data dihapus, akses ke riwayat ujian tamu bisa hilang. Memblokir cookie yang diperlukan dapat mengganggu login dan fungsi lain.",
      ] },
      { title: "Masa penyimpanan dan penghapusan", paragraphs: [
        "Masa penyimpanan akun anggota, survei pendaftaran, jawaban simulasi, nilai dan survei hasil, serta tulisan dan hasil evaluasi AI berlangsung hingga akun ditutup. Masa penyimpanan untuk riwayat ujian tamu dan alamat email pengiriman hasil masih ditinjau.",
        "Data pribadi perlu dihapus setelah tujuan pemrosesan tercapai atau masa penyimpanannya berakhir, kecuali hukum mewajibkan penyimpanan lebih lanjut. Tautan verifikasi atau hasil dapat kedaluwarsa saat catatan terkait masih tersimpan.",
        "Untuk transaksi yang tunduk pada hukum perdagangan elektronik Korea, masa penyimpanan wajib adalah lima tahun untuk catatan kontrak dan pembatalan, lima tahun untuk catatan pembayaran dan penyediaan layanan, serta tiga tahun untuk catatan keluhan dan sengketa konsumen.",
      ], link: { href: retentionLaw, label: "Pasal 6 peraturan pelaksana perdagangan elektronik Korea (bahasa Korea)" } },
      { title: "Hak dan bantuan", paragraphs: [
        "Kamu atau perwakilan sahmu dapat menghubungi email di atas untuk meminta akses, koreksi, penghapusan, penghentian pemrosesan, penarikan persetujuan, atau penutupan akun. Pengelola memverifikasi identitas melalui email sebelum memproses permintaan. Portal Privasi Korea menyediakan informasi tentang konsultasi independen dan mediasi.",
      ], link: { href: privacyPortal, label: "Portal Privasi Korea" } },
    ],
  },
  zh: {
    intro: "本政策说明您在 TOPIQ 创建账号、参加模拟考试、使用 AI 写作导师或积分时，我们会使用哪些信息。",
    sections: [
      { title: "注册与登录", paragraphs: [
        "TOPIQ 使用邮箱地址和昵称创建账号并验证身份。如果您使用密码注册，我们会以哈希值的形式存储密码。如果您使用 Google 登录，我们会接收 Google 已验证的邮箱地址和账号标识符，并将其与您的 TOPIQ 账号关联。",
        "我们通过 Brevo 发送验证邮件，并向其提供收件人地址及包含验证链接的邮件内容。验证链接在 15 分钟内有效。",
      ] },
      { title: "学习问卷与模拟考试", paragraphs: [
        "在注册问卷中，经您同意，我们会将国籍、出生年份、参加 TOPIK 的目的、韩语学习时长、考试经历、当前等级和目标等级与账号关联。我们会分析学习者背景和问卷回答，并记录您同意的时间及同意声明的版本。",
        "参加 PBT 和 IBT 模拟考试时，我们会记录您参加的考试、答案、考试时间和分数，以显示成绩及历史记录。此前以访客身份参加的考试记录与当时的浏览器会话关联。您提交考后问卷时，经您同意，我们会处理您的邮箱地址、星级评分和学习问卷回答。发送成绩邮件时，我们会向 Brevo 提供收件人地址、考试名称和成绩链接。",
        "TOPIQ 使用阅读和听力水平测试及 PBT 阅读、听力第 1 套题的答案（包括以往作答记录），估算各项能力水平和 TOPIK 等级范围并推荐练习难度。会员的测试答案和水平会与账号关联，保存至您注销账号为止。",
        "访客测试答案与当前浏览器会话关联，自测试开始起 24 小时内有效。在此期间使用同一浏览器登录或注册并查看结果时，答案可与会员账号关联。如果账号中已有测试记录，本次访客测试结果会单独显示。",
      ] },
      { title: "AI 写作评估", paragraphs: [
        "当您请求评估时，我们会将提交的答案和评估结果保存在账号的写作记录中。我们会向外部 AI 服务传送评估所需的试题、答案、评估指南、反馈语言及请求标识符。如果您在答案中填写姓名或联系方式，这些信息也会一并传送。",
      ] },
      { title: "内部统计与产品改进", paragraphs: [
        "TOPIQ 在收集目的和您同意的范围内，使用问卷回答及提交的答案进行内部统计并改进学习功能。运营方可查看学习记录和付款记录。问卷回答和答案不会用于广告或营销，也不会提供给学校或合作伙伴。",
      ] },
      { title: "积分与付款", paragraphs: [
        "为计算余额并供您查看付款记录，TOPIQ 会记录积分的发放、冻结及使用情况，购买金额和币种，订阅和付款状态，以及 Stripe 的客户、付款、订阅和账单标识符。购买时，您在 Stripe 付款页面输入付款方式信息。",
      ] },
      { title: "Cookie 与浏览器存储", paragraphs: [
        "TOPIQ 使用会话 Cookie 维持登录状态并识别既有的访客考试记录，同时使用安全 Cookie 防止请求伪造。您选择的语言会保存在浏览器中，听力播放状态等部分进度信息会保存在当前标签页中。打开页面时会加载 Google 标签脚本，访问时的 IP 地址等请求信息可能会在此过程中传送给 Google。",
        "您可以在浏览器设置中阻止 Cookie 或删除网站数据。删除数据后，您可能难以访问访客考试记录。阻止必要的 Cookie 会导致登录等部分功能受限。",
      ] },
      { title: "保存期限与销毁", paragraphs: [
        "会员账号和注册问卷、模拟考试答案和分数及考后问卷、AI 写作答案及评估结果原则上保存至会员注销账号为止。访客考试记录及用于发送成绩的邮箱地址需要另行确定保存期限，目前正在确认中。",
        "处理目的已实现或保存期限已届满的个人信息将予以销毁，但相关法律法规要求保留的除外。验证链接和成绩链接的有效期与服务器上记录的保存期限相互独立。",
        "对于适用韩国电子商务相关法律法规的交易，合同及撤回购买记录、付款及服务提供记录的法定保存期限均为 5 年，消费者投诉及争议处理记录的法定保存期限为 3 年。",
      ], link: { href: retentionLaw, label: "韩国《电子商务法施行令》第 6 条（韩文）" } },
      { title: "用户权利与咨询", paragraphs: [
        "用户或其法定代理人可通过上方咨询邮箱请求查阅、更正或删除个人信息，暂停处理、撤回同意或注销账号。运营方将通过邮件核实身份后处理请求。有关外部咨询或争议调解的流程，请查阅个人信息门户网站。",
      ], link: { href: privacyPortal, label: "个人信息门户网站" } },
    ],
  },
  vi: {
    intro: "Chính sách này giải thích những thông tin được sử dụng khi bạn tạo tài khoản, thi thử, sử dụng Gia sư viết AI hoặc dùng điểm trên TOPIQ.",
    sections: [
      { title: "Đăng ký và đăng nhập", paragraphs: [
        "TOPIQ sử dụng địa chỉ email và biệt danh để tạo tài khoản và xác minh danh tính. Nếu bạn đăng ký bằng mật khẩu, chúng tôi lưu mật khẩu dưới dạng giá trị băm. Nếu bạn đăng nhập bằng Google, chúng tôi nhận địa chỉ email đã được Google xác minh cùng mã định danh tài khoản và liên kết các thông tin này với tài khoản TOPIQ của bạn.",
        "Chúng tôi gửi email xác minh qua Brevo. Brevo nhận địa chỉ người nhận và nội dung email chứa liên kết xác minh. Liên kết có hiệu lực trong 15 phút.",
      ] },
      { title: "Khảo sát học tập và thi thử", paragraphs: [
        "Khi bạn đồng ý trong khảo sát đăng ký, chúng tôi liên kết quốc tịch, năm sinh, mục đích thi TOPIK, thời gian học tiếng Hàn, kinh nghiệm dự thi, cấp độ hiện tại và cấp độ mục tiêu với tài khoản của bạn. Chúng tôi phân tích thông tin nền của người học và câu trả lời khảo sát, đồng thời ghi lại thời điểm bạn đồng ý và phiên bản nội dung đã được bạn chấp thuận.",
        "Đối với bài thi thử PBT và IBT, chúng tôi ghi lại bài thi bạn đã làm, câu trả lời, thời điểm dự thi và điểm số để hiển thị kết quả và lịch sử thi. Lịch sử thi trước đây khi bạn chưa có tài khoản được liên kết với phiên trình duyệt lúc đó. Khi bạn gửi khảo sát sau khi thi và đồng ý cho phép xử lý, chúng tôi xử lý địa chỉ email, số sao đánh giá và câu trả lời khảo sát học tập. Khi gửi email kết quả, chúng tôi cung cấp cho Brevo địa chỉ người nhận, tên bài thi và liên kết xem kết quả.",
        "TOPIQ sử dụng câu trả lời trong bài kiểm tra trình độ và đề PBT số 1 của phần đọc và nghe, kể cả các lần làm bài trước, để ước tính từng kỹ năng, khoảng cấp độ TOPIK và gợi ý độ khó khi luyện tập. Câu trả lời trong bài kiểm tra và trình độ được lưu cùng tài khoản cho đến khi bạn đóng tài khoản.",
        "Câu trả lời khi chưa đăng nhập được liên kết với phiên trình duyệt và có hiệu lực trong 24 giờ kể từ khi bắt đầu kiểm tra. Nếu bạn đăng nhập hoặc đăng ký trên cùng trình duyệt để xem kết quả, câu trả lời có thể được liên kết với tài khoản. Nếu tài khoản đã có lịch sử kiểm tra, chúng tôi hiển thị riêng kết quả lần này.",
      ] },
      { title: "Chấm bài viết bằng AI", paragraphs: [
        "Khi bạn yêu cầu chấm bài, chúng tôi lưu bài đã nộp và kết quả chấm trong lịch sử luyện viết của tài khoản. Chúng tôi gửi cho dịch vụ AI bên ngoài đề bài, bài làm, hướng dẫn chấm, ngôn ngữ phản hồi và mã định danh yêu cầu cần thiết cho việc chấm bài. Nếu bạn ghi tên hoặc thông tin liên hệ trong bài làm, các thông tin này cũng sẽ được gửi đi.",
      ] },
      { title: "Thống kê nội bộ và cải tiến sản phẩm", paragraphs: [
        "TOPIQ sử dụng câu trả lời khảo sát và bài làm đã nộp để thống kê nội bộ và cải tiến các tính năng học tập trong phạm vi mục đích thu thập và sự đồng ý của bạn. Đơn vị vận hành có thể xem lịch sử học tập và thanh toán. Chúng tôi không sử dụng câu trả lời khảo sát hay bài làm cho quảng cáo, tiếp thị và không cung cấp cho trường học hoặc đối tác.",
      ] },
      { title: "Điểm và thanh toán", paragraphs: [
        "Để tính số dư và cho phép tra cứu lịch sử thanh toán, TOPIQ ghi lại lịch sử cấp, tạm giữ và sử dụng điểm, số tiền và loại tiền tệ của giao dịch, trạng thái đăng ký và thanh toán, cùng mã định danh khách hàng, giao dịch thanh toán, đăng ký và hóa đơn trên Stripe. Khi mua hàng, bạn nhập thông tin về phương thức thanh toán trên trang thanh toán của Stripe.",
      ] },
      { title: "Cookie và bộ nhớ trình duyệt", paragraphs: [
        "TOPIQ dùng cookie phiên để duy trì trạng thái đăng nhập và nhận diện lịch sử thi trước đây của khách, cùng cookie bảo mật để ngăn chặn yêu cầu giả mạo. Ngôn ngữ bạn chọn được lưu trong trình duyệt. Một số thông tin tiến độ như trạng thái phát bài nghe được lưu trong thẻ hiện tại. Khi mở trang, trình duyệt tải tập lệnh thẻ Google. Trong quá trình này, thông tin yêu cầu như địa chỉ IP truy cập có thể được gửi đến Google.",
        "Bạn có thể chặn cookie hoặc xóa dữ liệu trang web trong cài đặt trình duyệt. Sau khi xóa, bạn có thể gặp khó khăn khi truy cập lịch sử thi với tư cách khách. Nếu chặn cookie thiết yếu, một số tính năng như đăng nhập sẽ bị hạn chế.",
      ] },
      { title: "Thời hạn lưu giữ và tiêu hủy", paragraphs: [
        "Theo nguyên tắc lưu giữ, tài khoản và khảo sát đăng ký của thành viên, bài làm, điểm số và khảo sát sau khi thi thử, bài viết và kết quả chấm bằng AI được lưu đến khi thành viên đóng tài khoản. Lịch sử thi của khách và địa chỉ email dùng để gửi kết quả cần có thời hạn lưu giữ riêng. Chúng tôi đang xác định các thời hạn này.",
        "Dữ liệu cá nhân sẽ được tiêu hủy khi đã đạt mục đích xử lý hoặc hết thời hạn lưu giữ, trừ trường hợp pháp luật liên quan yêu cầu tiếp tục lưu trữ. Thời hạn hiệu lực của liên kết xác minh và liên kết kết quả độc lập với thời hạn lưu giữ hồ sơ trên máy chủ.",
        "Đối với các giao dịch thuộc phạm vi điều chỉnh của pháp luật Hàn Quốc về thương mại điện tử, thời hạn lưu giữ theo luật định là 5 năm cho hồ sơ hợp đồng và hủy giao dịch, 5 năm cho hồ sơ thanh toán và cung cấp dịch vụ, và 3 năm cho hồ sơ xử lý khiếu nại và tranh chấp của người tiêu dùng.",
      ], link: { href: retentionLaw, label: "Điều 6 Nghị định thi hành Luật Thương mại điện tử Hàn Quốc (tiếng Hàn)" } },
      { title: "Quyền của người dùng và thông tin liên hệ", paragraphs: [
        "Người dùng hoặc người đại diện theo pháp luật có thể gửi yêu cầu qua địa chỉ email liên hệ ở trên để xem, chỉnh sửa, xóa dữ liệu cá nhân, tạm dừng xử lý, rút lại sự đồng ý hoặc đóng tài khoản. Đơn vị vận hành xử lý yêu cầu sau khi xác minh danh tính qua email. Bạn có thể xem thủ tục tư vấn bên ngoài hoặc hòa giải tranh chấp tại Cổng thông tin về quyền riêng tư.",
      ], link: { href: privacyPortal, label: "Cổng thông tin về quyền riêng tư" } },
    ],
  },
};

export default function PrivacyPage() {
  return <><SiteHeader /><main id="main-content" className="licenses-main page-container" tabIndex={-1}>
    <PolicyDocument kind="privacy" copy={copy} />
  </main><SiteFooter /></>;
}
