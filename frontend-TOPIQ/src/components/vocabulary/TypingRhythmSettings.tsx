"use client";

import { Settings2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Language } from "@/lib/landing-content";
import { CONSONANTS, keyLabelForGlyph, LANES, replaceLaneGlyph, VOWELS } from "@/lib/vocabulary/typing-rhythm";
import styles from "./TypingRhythmSettings.module.css";

const copy = {
  ko: {
    title: "자모 설정", lane: "레인", hint: "자모를 고르면 입력 키도 두벌식 자판에 맞춰 바뀝니다. 이미 사용 중인 자모를 고르면 두 자리가 서로 바뀝니다.",
    consonants: "자음", vowels: "모음", reset: "기본값 복원", cancel: "취소", apply: "적용",
  },
  en: {
    title: "Letter settings", lane: "Lane", hint: "Each letter uses its key on the Korean two-set keyboard. Choosing a letter already in use swaps the two lanes.",
    consonants: "Consonants", vowels: "Vowels", reset: "Reset to defaults", cancel: "Cancel", apply: "Apply",
  },
  id: {
    title: "Pengaturan huruf", lane: "Jalur", hint: "Setiap huruf memakai tombol sesuai tata letak Korea Dubeolsik. Jika huruf sudah dipakai, kedua huruf akan bertukar tempat.",
    consonants: "Konsonan", vowels: "Vokal", reset: "Pulihkan bawaan", cancel: "Batal", apply: "Terapkan",
  },
  zh: {
    title: "字母设置", lane: "轨道", hint: "选择字母后，按键会根据韩语两套式键盘自动调整。选择已在使用的字母时，两个字母会交换位置。",
    consonants: "辅音", vowels: "元音", reset: "恢复默认设置", cancel: "取消", apply: "应用",
  },
  vi: {
    title: "Cài đặt chữ cái", lane: "Làn", hint: "Khi chọn chữ cái, phím tương ứng sẽ thay đổi theo bàn phím tiếng Hàn Dubeolsik. Nếu chọn chữ đã dùng, hai chữ sẽ đổi chỗ.",
    consonants: "Phụ âm", vowels: "Nguyên âm", reset: "Khôi phục mặc định", cancel: "Hủy", apply: "Áp dụng",
  },
};

type Props = {
  language: Language;
  glyphs: readonly string[];
  disabled: boolean;
  onOpen: () => void;
  onSave: (glyphs: string[]) => void;
};

function glyphOption(glyph: string) {
  return <option key={glyph} value={glyph} lang="ko">{glyph} · {keyLabelForGlyph(glyph)}</option>;
}

export default function TypingRhythmSettings({ language, glyphs, disabled, onOpen, onSave }: Props) {
  const t = copy[language];
  const [draft, setDraft] = useState(() => [...glyphs]);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function open() {
    const element = dialog.current;
    if (!element || element.open) return;
    setDraft([...glyphs]);
    element.showModal();
    onOpen();
  }

  function dismiss() {
    dialog.current?.close();
    trigger.current?.focus({ preventScroll: true });
  }

  return <>
    <button ref={trigger} type="button" className={styles.trigger} aria-haspopup="dialog" disabled={disabled}
      onClick={open}>
      <Settings2 size={16} aria-hidden="true" />{t.title}
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="rhythm-settings-title"
      aria-describedby="rhythm-settings-hint" onCancel={event => { event.preventDefault(); dismiss(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (draft.some((glyph, index) => glyph !== glyphs[index])) onSave(draft);
        dismiss();
      }}>
        <h2 id="rhythm-settings-title">{t.title}</h2>
        <p id="rhythm-settings-hint">{t.hint}</p>
        <div className={styles.lanes}>
          {LANES.map((lane, index) => <label key={lane.code}>
            <span>{t.lane} {index + 1}</span>
            <select value={draft[index]} onChange={event => {
              const glyph = event.target.value;
              setDraft(current => replaceLaneGlyph(current, index, glyph));
            }}>
              <optgroup label={t.consonants}>{CONSONANTS.map(glyphOption)}</optgroup>
              <optgroup label={t.vowels}>{VOWELS.map(glyphOption)}</optgroup>
            </select>
          </label>)}
        </div>
        <div className={styles.actions}>
          <button className={styles.reset} type="button" onClick={() => setDraft(LANES.map(lane => lane.glyph))}>{t.reset}</button>
          <button className="button vocabulary-secondary" type="button" onClick={dismiss}>{t.cancel}</button>
          <button className="button button-primary" type="submit">{t.apply}</button>
        </div>
      </form>
    </dialog>
  </>;
}
