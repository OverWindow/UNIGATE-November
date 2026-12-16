"use client";

import { useApp } from "@/app/providers";

interface Document { name: string; href: string }
interface Entry { name: string; version: string; license: string; sourceUrl: string; documents: Document[] }

const content = {
  ko: {
    title: "오픈소스 라이선스", intro: "TOPIQ에서 사용하는 소프트웨어와 사전 데이터의 출처 및 이용조건입니다. 각 항목에서 원문 고지를 확인할 수 있습니다.",
    dataTitle: "Garu와 사전 데이터", source: "프로젝트 원문", notices: "라이선스·저작권 고지 원문", bundled: "Next.js에 포함된 구성요소 고지",
    engine: "Garu 엔진 및 패키지 코드: Copyright 2026 Yongjin Cho. Apache License 2.0.",
    model: "Garu 0.13.0의 엔진과 모델 파일을 수정 없이 사용합니다. Garu가 포함한 사전 데이터에는 아래 출처별 이용조건이 적용됩니다.",
    mecab: "mecab-ko-dic — Eunjeon project, Yongwoon Lee, Yungho Yu 및 기여자. Apache-2.0.",
    nikl: "한국어기초사전 — 국립국어원. 우리말샘 — 국립국어원 및 원문에 표시된 기여자. CC BY-SA 2.0 KR.",
    changes: "Garu의 사전 데이터 선별·정규화와 변경 내역, 출처별 기록은 아래 models/NOTICE.md 및 bulk-provenance.json에 보존되어 있습니다. 해당 CC 데이터의 변경물을 배포할 때에는 동일조건변경허락 조건이 적용됩니다.",
    dictionary: "예문 단어 뜻은 국립국어원 한국어기초사전의 내려받기 자료를 바탕으로 제공합니다. 자료를 뜻풀이별로 정리하고 표제어의 유니코드와 앞뒤 공백을 정규화했습니다.",
    terms: "CC BY-SA 2.0 KR 이용조건", libraries: "소프트웨어", more: "포함된 고지 보기",
  },
  en: {
    title: "Open-source licenses", intro: "Sources and terms for software and dictionary data used by TOPIQ. Original notices are linked below.",
    dataTitle: "Garu and dictionary data", source: "Project source", notices: "Original license and copyright notices", bundled: "Notices for components bundled with Next.js",
    engine: "Garu engine and package code: Copyright 2026 Yongjin Cho. Apache License 2.0.",
    model: "TOPIQ uses the Garu 0.13.0 engine and model files without modification. Its bundled dictionary data retains the following source-specific terms.",
    mecab: "mecab-ko-dic — Eunjeon project, Yongwoon Lee, Yungho Yu and contributors. Apache-2.0.",
    nikl: "Korean Basic Dictionary — National Institute of Korean Language. Urimalsaem — National Institute of Korean Language and contributors credited by the source. CC BY-SA 2.0 KR.",
    changes: "Garu's selection, normalization, modifications and source records are preserved in models/NOTICE.md and bulk-provenance.json below. Distributed adaptations of the CC-licensed data are subject to ShareAlike.",
    dictionary: "Example-word definitions use downloaded Korean Basic Dictionary data from the National Institute of Korean Language, organized by sense with normalized headword Unicode and trimmed whitespace.",
    terms: "CC BY-SA 2.0 KR terms", libraries: "Software", more: "View bundled notices",
  },
  id: {
    title: "Lisensi sumber terbuka", intro: "Sumber dan ketentuan perangkat lunak serta data kamus yang digunakan TOPIQ. Pemberitahuan asli tersedia melalui tautan di bawah.",
    dataTitle: "Garu dan data kamus", source: "Sumber proyek", notices: "Lisensi dan pemberitahuan hak cipta asli", bundled: "Pemberitahuan komponen dalam Next.js",
    engine: "Mesin dan kode paket Garu: Copyright 2026 Yongjin Cho. Apache License 2.0.",
    model: "TOPIQ menggunakan mesin dan model Garu 0.13.0 tanpa modifikasi. Data kamus di dalamnya tetap mengikuti ketentuan masing-masing sumber berikut.",
    mecab: "mecab-ko-dic — Eunjeon project, Yongwoon Lee, Yungho Yu dan kontributor. Apache-2.0.",
    nikl: "Korean Basic Dictionary — National Institute of Korean Language. Urimalsaem — National Institute of Korean Language dan kontributor yang tercantum pada sumber. CC BY-SA 2.0 KR.",
    changes: "Pemilihan, normalisasi, perubahan, dan catatan sumber data Garu disimpan dalam models/NOTICE.md serta bulk-provenance.json di bawah. Adaptasi data berlisensi CC yang dibagikan wajib mengikuti ketentuan BerbagiSerupa.",
    dictionary: "Arti kata dalam contoh berasal dari data unduhan Korean Basic Dictionary milik National Institute of Korean Language, disusun per makna dengan normalisasi Unicode kata utama dan penghapusan spasi di awal dan akhir.",
    terms: "Ketentuan CC BY-SA 2.0 KR", libraries: "Perangkat lunak", more: "Lihat pemberitahuan komponen",
  },
  zh: {
    title: "开源许可证", intro: "以下列出了 TOPIQ 使用的软件和词典数据的来源及使用条件。您可以通过各项链接查阅声明原文。",
    dataTitle: "Garu 与词典数据", source: "项目源码", notices: "许可证和版权声明原文", bundled: "Next.js 所含组件的声明",
    engine: "Garu 引擎和软件包代码版权所有 © 2026 Yongjin Cho。采用 Apache License 2.0。",
    model: "TOPIQ 使用未经修改的 Garu 0.13.0 引擎和模型文件。Garu 所含的词典数据适用以下各来源的使用条件。",
    mecab: "mecab-ko-dic 来自 Eunjeon 项目、Yongwoon Lee、Yungho Yu 及其他贡献者。采用 Apache-2.0。",
    nikl: "《韩国语基础词典》由韩国国立国语院编纂。《Urimalsaem》来自韩国国立国语院及原文列明的贡献者。采用 CC BY-SA 2.0 KR。",
    changes: "下方的 models/NOTICE.md 和 bulk-provenance.json 保留了 Garu 对词典数据的筛选、规范化、修改及各项来源记录。分发上述 CC 许可数据的改编作品时，须遵守“相同方式共享”条款。",
    dictionary: "例句中的词义来自韩国国立国语院提供下载的《韩国语基础词典》数据。我们按义项整理数据，对词头进行了 Unicode 规范化，并去除了首尾空格。",
    terms: "CC BY-SA 2.0 KR 使用条款", libraries: "软件", more: "查看所含声明",
  },
  vi: {
    title: "Giấy phép nguồn mở", intro: "Dưới đây là nguồn và điều kiện sử dụng phần mềm, dữ liệu từ điển trên TOPIQ. Bạn có thể xem thông báo gốc qua liên kết ở từng mục.",
    dataTitle: "Garu và dữ liệu từ điển", source: "Mã nguồn dự án", notices: "Giấy phép và thông báo bản quyền gốc", bundled: "Thông báo về các thành phần đi kèm Next.js",
    engine: "Bản quyền công cụ và mã gói Garu © 2026 thuộc về Yongjin Cho. Áp dụng Apache License 2.0.",
    model: "TOPIQ sử dụng nguyên trạng công cụ và các tệp mô hình Garu 0.13.0. Dữ liệu từ điển đi kèm Garu tuân theo điều kiện của từng nguồn dưới đây.",
    mecab: "mecab-ko-dic của dự án Eunjeon, Yongwoon Lee, Yungho Yu và các cộng tác viên. Áp dụng Apache-2.0.",
    nikl: "Từ điển tiếng Hàn cơ sở của Viện Quốc ngữ Quốc gia Hàn Quốc. Urimalsaem của Viện Quốc ngữ Quốc gia Hàn Quốc và các cộng tác viên được ghi tên trong tài liệu gốc. Áp dụng CC BY-SA 2.0 KR.",
    changes: "Các tệp models/NOTICE.md và bulk-provenance.json bên dưới lưu hồ sơ về việc Garu chọn lọc, chuẩn hóa, chỉnh sửa dữ liệu từ điển và ghi nhận từng nguồn. Khi phân phối bản sửa đổi của dữ liệu có giấy phép CC này, bạn phải tuân thủ điều kiện Chia sẻ tương tự (ShareAlike).",
    dictionary: "Nghĩa của từ trong câu ví dụ dựa trên dữ liệu tải xuống từ Từ điển tiếng Hàn cơ sở của Viện Quốc ngữ Quốc gia Hàn Quốc. Chúng tôi đã sắp xếp dữ liệu theo từng nghĩa, chuẩn hóa Unicode và loại bỏ khoảng trắng ở hai đầu mỗi mục từ.",
    terms: "Điều kiện sử dụng CC BY-SA 2.0 KR", libraries: "Phần mềm", more: "Xem các thông báo đi kèm",
  },
};

export default function OpenSourceLicenses({ entries, bundled }: { entries: Entry[]; bundled: Document[] }) {
  const { language } = useApp();
  const t = content[language];
  return <main id="main-content" className="licenses-main page-container" tabIndex={-1}>
    <h1>{t.title}</h1>
    <p className="licenses-intro">{t.intro}</p>
    <section className="licenses-data" aria-labelledby="licenses-data-title">
      <h2 id="licenses-data-title">{t.dataTitle}</h2>
      <p>{t.engine}</p><p>{t.model}</p>
      <ul><li>{t.mecab}</li><li>{t.nikl}</li></ul>
      <p>{t.changes}</p><p>{t.dictionary}</p>
      <a href="https://creativecommons.org/licenses/by-sa/2.0/kr/" target="_blank" rel="noopener noreferrer">{t.terms}</a>
    </section>
    <h2>{t.libraries}</h2>
    <div className="licenses-list">{entries.map(entry => <section className="licenses-entry" key={entry.name}>
      <h3>{entry.name} <span>{entry.version}</span></h3>
      <p>{entry.license}</p>
      <a href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">{t.source}</a>
      <details><summary>{t.notices}</summary><ul>{entry.documents.map(doc => <li key={doc.href}>
        <a href={doc.href} target="_blank" rel="noopener noreferrer">{doc.name}</a>
      </li>)}</ul></details>
    </section>)}</div>
    <section className="licenses-bundled"><h2>{t.bundled}</h2>
      <details><summary>{t.more} ({bundled.length})</summary><ul>{bundled.map(doc => <li key={doc.href}>
        <a href={doc.href} target="_blank" rel="noopener noreferrer">{doc.name}</a>
      </li>)}</ul></details>
    </section>
  </main>;
}
