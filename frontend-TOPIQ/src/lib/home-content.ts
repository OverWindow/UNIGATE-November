import type { Language } from "./landing-content";

interface HomeContent {
  hero: { title: string; description: string; action: string; character: string };
  filmTitle: string;
  pricing: { title: string; trial: string; checkPrice: string };
  guide: { title: string; organizations: string; ministry: string; institute: string; points: string[]; action: string };
  uses: { title: string; description: string; cards: { title: string; description: string }[] };
  faq: { title: string; items: { question: string; answer: string }[] };
}

export const homeContent: Record<Language, HomeContent> = {
  ko: {
    hero: {
      action: "지금 사용해보기", character: "마우스 움직임에 반응하는 졸업 모자 캐릭터",
      title: "TOPIK II 실력을\n확인해보세요.",
      description: "TOPIK II 읽기와 듣기 50문항을 실전 또는 연습 모드로 풀고,\n정확한 응답 분석과 오답 해설을 확인할 수 있습니다.",
    },
    filmTitle: "TOPIQ를 소개합니다.",
    pricing: { title: "일단 무료로 시작하세요.", trial: "7일 무료 체험", checkPrice: "지금 혜택 확인하기" },
    guide: {
      title: "TOPIK 시험이란 무엇인가요?", organizations: "TOPIK 주관 기관", ministry: "대한민국 교육부", institute: "국립국제교육원",
      points: ["한국어가 모국어가 아닌 외국인과 재외동포를 위한 시험", "TOPIK I은 1급과 2급, TOPIK II는 3급부터 6급까지 평가", "공식 성적은 성적 발표일부터 2년 동안 유효", "대한민국 교육부 국립국제교육원이 주관"],
      action: "TOPIK 공식 시험 안내 보기",
    },
    uses: {
      title: "TOPIK 성적은 어디에 사용하나요?",
      description: "필요한 급수는 학교, 회사, 비자 종류에 따라 다릅니다.\n지원하기 전에 해당 기관의 최신 기준을 확인하세요.",
      cards: [
        { title: "한국 유학", description: "한국 대학과 대학원 입학, 졸업, 정부초청 장학생 프로그램에서 한국어 능력 확인에 활용될 수 있습니다." },
        { title: "취업과 경력", description: "한국과 해외의 기업 또는 공공기관에서 지원자의 한국어 능력을 확인하는 자료로 사용할 수 있습니다." },
        { title: "비자와 체류", description: "일부 취업 비자와 영주권 등 체류 자격을 신청할 때 TOPIK 성적이 필요하거나 도움이 될 수 있습니다." },
      ],
    },
    faq: {
      title: "TOPIK 자주 묻는 질문",
      items: [
        { question: "누가 TOPIK에 응시할 수 있나요?", answer: "한국어가 모국어가 아닌 외국인과 재외동포가 응시할 수 있습니다. 한국어 학습 수준을 확인하거나 유학, 취업, 체류 자격 신청에 성적이 필요한 사람이 주로 응시합니다." },
        { question: "TOPIK I과 TOPIK II는 어떻게 다른가요?", answer: "TOPIK I은 초급 학습자를 대상으로 1급과 2급을 평가합니다. TOPIK II는 중급과 고급 학습자를 대상으로 3급부터 6급까지 평가합니다." },
        { question: "TOPIK 성적은 얼마나 오래 사용할 수 있나요?", answer: "공식 TOPIK 성적은 성적 발표일부터 2년 동안 유효합니다. 제출할 기관의 마감일에 성적이 유효한지 미리 확인하세요." },
        { question: "대학이나 취업에 몇 급이 필요한가요?", answer: "필요한 급수는 대학, 전공, 회사, 비자 종류에 따라 다릅니다. 지원하려는 기관의 공식 모집 안내에서 최신 기준을 확인해야 합니다." },
        { question: "TOPIQ 모의고사 점수는 공식 성적인가요?", answer: "아닙니다. TOPIQ 점수와 예측 급수는 현재 실력을 확인하고 학습 계획을 세우기 위한 참고 자료입니다. 공식 성적은 국립국제교육원이 시행하는 TOPIK에 응시해야 받을 수 있습니다." },
      ],
    },
  },
  en: {
    hero: {
      action: "Try it now", character: "A character in a graduation cap that follows your pointer",
      title: "Find out where you stand in TOPIK II.",
      description: "Take 50-question TOPIK II reading and listening tests in timed or practice mode,\nthen review detailed response analysis and explanations.",
    },
    filmTitle: "Meet TOPIQ",
    pricing: { title: "Start for free.", trial: "7-day free trial", checkPrice: "Explore the benefits" },
    guide: {
      title: "What is the TOPIK test?", organizations: "TOPIK organizers", ministry: "Ministry of Education, Republic of Korea", institute: "National Institute for International Education",
      points: ["For overseas Koreans and international learners whose first language is not Korean", "TOPIK I awards Levels 1 and 2. TOPIK II awards Levels 3 to 6", "Official scores are valid for two years from the result date", "Administered by the National Institute for International Education in Korea"],
      action: "Read the official TOPIK guide",
    },
    uses: {
      title: "What can a TOPIK score be used for?",
      description: "The required level depends on the school, employer, or visa type.\nAlways check the latest rules from the organization you plan to apply to.",
      cards: [
        { title: "Study in Korea", description: "Universities, graduate schools, and Korean government scholarship programs may use TOPIK to confirm Korean language ability." },
        { title: "Jobs and careers", description: "Companies and public organizations in Korea or abroad may use TOPIK as evidence of an applicant's Korean skills." },
        { title: "Visas and residence", description: "A TOPIK score may be required or helpful for some work visas, permanent residence applications, and other residence programs." },
      ],
    },
    faq: {
      title: "Frequently asked questions about TOPIK",
      items: [
        { question: "Who can take TOPIK?", answer: "TOPIK is for overseas Koreans and international learners whose first language is not Korean. Many people take it to check their level or to support an application for study, work, or residence." },
        { question: "What is the difference between TOPIK I and TOPIK II?", answer: "TOPIK I is for beginner learners and awards Level 1 or Level 2. TOPIK II is for intermediate and advanced learners and awards Levels 3 to 6." },
        { question: "How long is a TOPIK score valid?", answer: "An official TOPIK score is valid for two years from the result announcement date. Check that your score will still be valid on the application deadline." },
        { question: "Which TOPIK level do I need for university or work?", answer: "The required level depends on the university, major, employer, and visa type. Check the latest official requirements from the organization you plan to apply to." },
        { question: "Is a TOPIQ mock test score an official TOPIK score?", answer: "No. TOPIQ scores and predicted levels help you understand your current skills and plan your study. You must take a TOPIK test administered by the National Institute for International Education to receive an official score." },
      ],
    },
  },
  id: {
    hero: {
      action: "Coba sekarang", character: "Karakter bertopi wisuda yang mengikuti gerakan kursor",
      title: "Ketahui kemampuan TOPIK II Anda.",
      description: "Kerjakan 50 soal membaca dan menyimak TOPIK II dalam mode simulasi atau latihan,\nlalu tinjau analisis jawaban dan pembahasannya.",
    },
    filmTitle: "Kenali TOPIQ",
    pricing: { title: "Mulai gratis.", trial: "Uji coba gratis 7 hari", checkPrice: "Lihat manfaatnya" },
    guide: {
      title: "Apa itu ujian TOPIK?", organizations: "Penyelenggara TOPIK", ministry: "Kementerian Pendidikan Republik Korea", institute: "National Institute for International Education",
      points: ["Untuk warga Korea di luar negeri dan pelajar yang bahasa ibunya bukan bahasa Korea", "TOPIK I menilai level 1 dan 2. TOPIK II menilai level 3 hingga 6", "Nilai resmi berlaku selama dua tahun sejak pengumuman hasil", "Diselenggarakan oleh National Institute for International Education di Korea"],
      action: "Lihat panduan resmi TOPIK",
    },
    uses: {
      title: "Untuk apa nilai TOPIK digunakan?",
      description: "Level yang diperlukan bergantung pada sekolah, perusahaan, atau jenis visa.\nPeriksa persyaratan terbaru dari institusi tujuan sebelum mendaftar.",
      cards: [
        { title: "Studi di Korea", description: "Universitas, program pascasarjana, dan beasiswa pemerintah Korea dapat menggunakan TOPIK untuk menilai kemampuan bahasa Korea." },
        { title: "Pekerjaan dan karier", description: "Perusahaan dan lembaga publik di Korea maupun luar negeri dapat menggunakan TOPIK sebagai bukti kemampuan bahasa Korea pelamar." },
        { title: "Visa dan izin tinggal", description: "Nilai TOPIK mungkin diperlukan atau bermanfaat untuk jenis visa kerja tertentu, izin tinggal permanen, dan program izin tinggal lainnya." },
      ],
    },
    faq: {
      title: "Pertanyaan umum tentang TOPIK",
      items: [
        { question: "Siapa yang dapat mengikuti TOPIK?", answer: "TOPIK ditujukan bagi warga Korea di luar negeri dan pelajar yang bahasa ibunya bukan bahasa Korea. Ujian ini dapat digunakan untuk mengetahui kemampuan bahasa atau mendukung pendaftaran studi, pekerjaan, dan izin tinggal." },
        { question: "Apa perbedaan TOPIK I dan TOPIK II?", answer: "TOPIK I ditujukan untuk pemula dan menilai level 1 atau 2. TOPIK II ditujukan untuk pelajar tingkat menengah dan lanjut, dengan level 3 hingga 6." },
        { question: "Berapa lama nilai TOPIK berlaku?", answer: "Nilai resmi TOPIK berlaku selama dua tahun sejak tanggal pengumuman hasil. Pastikan nilai masih berlaku pada batas waktu pendaftaran institusi tujuan." },
        { question: "Level berapa yang diperlukan untuk kuliah atau bekerja?", answer: "Level yang diperlukan bergantung pada universitas, jurusan, perusahaan, dan jenis visa. Periksa persyaratan terbaru dalam panduan resmi institusi tujuan." },
        { question: "Apakah nilai simulasi TOPIQ merupakan nilai resmi TOPIK?", answer: "Tidak. Nilai TOPIQ dan perkiraan level membantu Anda memahami kemampuan saat ini dan merencanakan belajar. Untuk memperoleh nilai resmi, ikuti TOPIK yang diselenggarakan oleh National Institute for International Education." },
      ],
    },
  },
  zh: {
    hero: {
      action: "立即体验", character: "跟随指针移动的学士帽吉祥物",
      title: "测测你的 TOPIK II 水平",
      description: "选择限时模拟或自由练习，完成 TOPIK II 阅读或听力的 50 道题，\n再查看详细的答题分析和错题解析。",
    },
    filmTitle: "认识 TOPIQ",
    pricing: { title: "免费开始学习", trial: "免费试用 7 天", checkPrice: "查看套餐权益" },
    guide: {
      title: "什么是 TOPIK？", organizations: "TOPIK 主办机构", ministry: "韩国教育部", institute: "韩国国立国际教育院",
      points: ["面向母语非韩语的外国人和海外韩侨", "TOPIK I 评定 1 至 2 级，TOPIK II 评定 3 至 6 级", "官方成绩自公布之日起两年内有效", "由韩国教育部下属的国立国际教育院主办"],
      action: "查看 TOPIK 官方考试指南",
    },
    uses: {
      title: "TOPIK 成绩有什么用？",
      description: "学校、用人单位和签证类型不同，所需的等级也不同。\n申请前请确认相关机构的最新要求。",
      cards: [
        { title: "赴韩留学", description: "申请韩国大学、研究生院或韩国政府奖学金时，可以用 TOPIK 成绩证明韩语水平。部分学校也将其列为毕业条件。" },
        { title: "求职与职业发展", description: "韩国及其他国家的企业和公共机构可以通过 TOPIK 成绩了解求职者的韩语水平。" },
        { title: "签证与居留", description: "申请部分工作签证、永久居留等资格时，可能需要提交 TOPIK 成绩，或可凭成绩获得一定优势。" },
      ],
    },
    faq: {
      title: "TOPIK 常见问题",
      items: [
        { question: "谁可以参加 TOPIK？", answer: "母语非韩语的外国人和海外韩侨可以参加。许多考生通过考试了解自己的韩语水平，或将成绩用于留学、求职和居留资格申请。" },
        { question: "TOPIK I 和 TOPIK II 有什么区别？", answer: "TOPIK I 面向初级学习者，评定 1 级和 2 级。TOPIK II 面向中高级学习者，评定 3 至 6 级。" },
        { question: "TOPIK 成绩的有效期是多久？", answer: "官方 TOPIK 成绩自公布之日起两年内有效。请提前确认在申请截止日当天成绩是否仍然有效。" },
        { question: "申请大学或求职需要达到几级？", answer: "具体等级取决于学校、专业、用人单位和签证类型。请查看申请机构发布的最新招生简章或招聘公告。" },
        { question: "TOPIQ 模拟考试成绩是官方成绩吗？", answer: "不是。TOPIQ 的分数和预估等级仅供了解当前水平、制定学习计划时参考。要取得官方成绩，需参加韩国国立国际教育院主办的 TOPIK 考试。" },
      ],
    },
  },
  vi: {
    hero: {
      action: "Thử ngay", character: "Nhân vật đội mũ tốt nghiệp chuyển động theo con trỏ",
      title: "Bạn đang ở trình độ nào trong kỳ thi TOPIK II?",
      description: "Làm 50 câu đọc hoặc nghe TOPIK II ở chế độ thi thử có tính giờ hoặc luyện tập,\nsau đó xem phân tích chi tiết và lời giải cho những câu sai.",
    },
    filmTitle: "Khám phá TOPIQ",
    pricing: { title: "Bắt đầu miễn phí", trial: "Dùng thử miễn phí 7 ngày", checkPrice: "Xem quyền lợi" },
    guide: {
      title: "TOPIK là kỳ thi gì?", organizations: "Đơn vị tổ chức TOPIK", ministry: "Bộ Giáo dục Hàn Quốc", institute: "Viện Giáo dục Quốc tế Quốc gia Hàn Quốc",
      points: ["Dành cho người nước ngoài và người Hàn Quốc ở nước ngoài có tiếng mẹ đẻ không phải là tiếng Hàn", "TOPIK I đánh giá cấp 1 và 2, TOPIK II đánh giá từ cấp 3 đến cấp 6", "Kết quả chính thức có giá trị trong 2 năm kể từ ngày công bố", "Do Viện Giáo dục Quốc tế Quốc gia trực thuộc Bộ Giáo dục Hàn Quốc tổ chức"],
      action: "Xem hướng dẫn chính thức về TOPIK",
    },
    uses: {
      title: "Kết quả TOPIK dùng để làm gì?",
      description: "Yêu cầu về cấp độ tùy thuộc vào trường, nhà tuyển dụng và loại thị thực.\nHãy kiểm tra yêu cầu mới nhất của đơn vị tiếp nhận trước khi nộp hồ sơ.",
      cards: [
        { title: "Du học Hàn Quốc", description: "Kết quả TOPIK có thể dùng để chứng minh năng lực tiếng Hàn khi xét tuyển hoặc xét tốt nghiệp đại học, sau đại học và khi xin học bổng Chính phủ Hàn Quốc." },
        { title: "Việc làm và sự nghiệp", description: "Doanh nghiệp và cơ quan công lập tại Hàn Quốc cũng như ở các nước khác có thể dùng kết quả TOPIK để đánh giá năng lực tiếng Hàn của ứng viên." },
        { title: "Thị thực và cư trú", description: "Kết quả TOPIK có thể là yêu cầu bắt buộc hoặc là lợi thế khi xin một số loại thị thực lao động, quyền thường trú và các tư cách cư trú khác." },
      ],
    },
    faq: {
      title: "Câu hỏi thường gặp về TOPIK",
      items: [
        { question: "Ai có thể thi TOPIK?", answer: "Người nước ngoài và người Hàn Quốc ở nước ngoài có tiếng mẹ đẻ không phải là tiếng Hàn có thể dự thi. Nhiều người thi để biết trình độ của mình hoặc để nộp hồ sơ du học, xin việc hay xin tư cách cư trú." },
        { question: "TOPIK I và TOPIK II khác nhau thế nào?", answer: "TOPIK I dành cho người học sơ cấp và đánh giá cấp 1, 2. TOPIK II dành cho người học trung cấp và cao cấp, đánh giá từ cấp 3 đến cấp 6." },
        { question: "Kết quả TOPIK có giá trị trong bao lâu?", answer: "Kết quả TOPIK chính thức có giá trị trong 2 năm kể từ ngày công bố. Hãy kiểm tra xem kết quả của bạn còn hiệu lực vào hạn cuối nộp hồ sơ hay không." },
        { question: "Cần TOPIK cấp mấy để vào đại học hoặc xin việc?", answer: "Cấp độ cần đạt tùy thuộc vào trường, ngành học, nhà tuyển dụng và loại thị thực. Hãy kiểm tra yêu cầu mới nhất trong thông báo chính thức của đơn vị tiếp nhận hồ sơ." },
        { question: "Điểm thi thử trên TOPIQ có phải là kết quả TOPIK chính thức không?", answer: "Không. Điểm và cấp độ dự đoán trên TOPIQ giúp bạn đánh giá trình độ hiện tại và lập kế hoạch học tập. Để có kết quả chính thức, bạn cần dự kỳ thi TOPIK do Viện Giáo dục Quốc tế Quốc gia Hàn Quốc tổ chức." },
      ],
    },
  },
};
