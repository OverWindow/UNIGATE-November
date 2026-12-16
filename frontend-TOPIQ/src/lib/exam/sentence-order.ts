import type { Language } from "../landing-content";

export function moveSentence(order: (string | null)[], id: string, target: number | null) {
  const next = [...order];
  const source = next.indexOf(id);
  if (source !== -1) next[source] = target === null ? null : next[target];
  if (target !== null) next[target] = id;
  return next;
}

export const sentenceOrderCopy: Record<Language, {
  answer: string; bank: string; empty: string; hint: string; returnSentence: string;
  allPlaced: string; selected: string; partial: string;
}> = {
  ko: {
    answer: "답안 배열", bank: "제시문", empty: "문장을 끌어 놓으세요",
    hint: "문장을 끌어 놓거나, 문장을 선택한 뒤 답안 칸을 선택하세요. 채워진 칸으로 옮기면 문장이 교체됩니다.",
    returnSentence: "선택한 문장 되돌리기", allPlaced: "모든 문장을 배치했습니다. 문장을 이곳으로 끌어 되돌릴 수 있습니다.",
    selected: "선택한 문장", partial: "미응답 · 배열 미완성",
  },
  en: {
    answer: "Your order", bank: "Sentences", empty: "Drag a sentence here",
    hint: "Drag a sentence, or select it and then select an answer slot. Moving to a filled slot exchanges the sentences.",
    returnSentence: "Return selected sentence", allPlaced: "All sentences placed. Drag a sentence back here to return it.",
    selected: "Selected sentence", partial: "Unanswered · incomplete order",
  },
  id: {
    answer: "Urutan jawaban", bank: "Kalimat", empty: "Seret kalimat ke sini",
    hint: "Seret kalimat, atau pilih kalimat lalu pilih kotak jawaban. Memindahkan ke kotak terisi akan menukar kalimat.",
    returnSentence: "Kembalikan kalimat terpilih", allPlaced: "Semua kalimat telah ditempatkan. Seret kalimat kembali ke sini untuk mengembalikannya.",
    selected: "Kalimat terpilih", partial: "Belum dijawab · urutan belum lengkap",
  },
  zh: {
    answer: "答题区", bank: "待选句子", empty: "将句子拖到此处",
    hint: "可将句子拖到答题框中，也可先选句子再选答题框。移到已有句子的框中时，两个句子会交换位置。",
    returnSentence: "放回所选句子", allPlaced: "所有句子已放好。可将句子拖回此处。",
    selected: "所选句子", partial: "未作答 · 排序未完成",
  },
  vi: {
    answer: "Thứ tự trả lời", bank: "Các câu cho sẵn", empty: "Kéo câu vào đây",
    hint: "Kéo câu vào ô trả lời hoặc chọn câu rồi chọn ô. Nếu ô đã có câu, hai câu sẽ đổi chỗ.",
    returnSentence: "Trả câu đã chọn về chỗ cũ", allPlaced: "Đã xếp hết các câu. Bạn có thể kéo câu về đây để bỏ chọn.",
    selected: "Câu đã chọn", partial: "Chưa trả lời · Chưa xếp xong",
  },
};
