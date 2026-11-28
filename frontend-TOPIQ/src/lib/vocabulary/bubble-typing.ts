export const bubbleRows = [
  ["수박", "참외", "포도", "자두"],
  ["구름", "햇살", "바람", "무지개"],
  ["토끼", "다람쥐", "여우", "너구리"],
  ["우유", "식빵", "딸기", "치즈"],
  ["연필", "공책", "필통", "지우개"],
  ["파도", "모래", "조개", "소라"],
  ["기린", "하마", "사자", "코끼리"],
  ["장미", "목련", "국화", "개나리"],
  ["라면", "만두", "김밥", "떡볶이"],
  ["별빛", "은하수", "달빛", "혜성"],
  ["하양", "연두", "분홍", "보라"],
  ["고구마", "감자", "당근", "오이"],
] as const;

export const rowSize = bubbleRows[0].length;

export function bubbleRowIndex(firstRow: number, hits: number) {
  return (firstRow + Math.floor(hits / rowSize)) % bubbleRows.length;
}

export function matchBubbleWords(value: string, consumed: number, hits: number, firstRow: number) {
  // The native IME owns the text. Keep a cursor so its final input event cannot score twice.
  const text = value.normalize("NFC");
  consumed = Math.min(consumed, text.length);
  let draft = text.slice(consumed).trimStart();
  let target: string = bubbleRows[bubbleRowIndex(firstRow, hits)][hits % rowSize];
  while (draft.startsWith(target)) {
    draft = draft.slice(target.length).trimStart();
    consumed = text.length - draft.length;
    hits++;
    target = bubbleRows[bubbleRowIndex(firstRow, hits)][hits % rowSize];
  }
  return { consumed, hits, draft, target };
}

export function commitBubbleDraft(field: HTMLInputElement, draft: string) {
  const text = field.value;
  const removed = text.normalize("NFC").length - draft.length;
  const offset = (position: number | null) =>
    Math.max(0, text.slice(0, position ?? text.length).normalize("NFC").length - removed);
  const start = offset(field.selectionStart);
  const end = offset(field.selectionEnd);
  const direction = field.selectionDirection ?? "none";
  field.value = draft;
  field.setSelectionRange(start, end, direction);
}
