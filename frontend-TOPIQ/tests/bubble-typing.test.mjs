import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/vocabulary/bubble-typing.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { commitBubbleDraft, matchBubbleWords } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("a missing or incorrect final consonant can be corrected before the word pops", () => {
  let result = matchBubbleWords("", 0, 0, 0);
  for (const draft of ["수바", "수방", "수바"]) {
    result = matchBubbleWords(draft, result.consumed, result.hits, 0);
    assert.deepEqual(result, { consumed: 0, hits: 0, draft, target: "수박" });
  }
  result = matchBubbleWords("수박", result.consumed, result.hits, 0);
  assert.deepEqual(result, { consumed: 2, hits: 1, draft: "", target: "참외" });
});

test("composition and commit for the same NFC or decomposed word produce one hit", () => {
  const composing = matchBubbleWords("수박".normalize("NFD"), 0, 0, 0);
  assert.deepEqual(composing, { consumed: 2, hits: 1, draft: "", target: "참외" });
  const committed = matchBubbleWords("수박", composing.consumed, composing.hits, 0);
  assert.deepEqual(committed, composing);
  const next = matchBubbleWords("수박참".normalize("NFD"), committed.consumed, committed.hits, 0);
  assert.deepEqual(next, { consumed: 2, hits: 1, draft: "참", target: "참외" });
});

test("continuous input crosses a row once and keeps the unfinished next word", () => {
  const text = "수박참외포도자두구름햇";
  const result = matchBubbleWords(text, 0, 0, 0);
  assert.deepEqual(result, { consumed: 10, hits: 5, draft: "햇", target: "햇살" });
  assert.deepEqual(matchBubbleWords(text, result.consumed, result.hits, 0), result);
});

test("word separators are optional and can appear between rows", () => {
  const prefix = "  수박  참외\t포도 자두\n 구름 ";
  const result = matchBubbleWords(prefix + "햇", 0, 0, 0);
  assert.deepEqual(result, { consumed: prefix.length, hits: 5, draft: "햇", target: "햇살" });
});

test("deleting scored text clamps the cursor and preserves the next target", () => {
  const first = matchBubbleWords("수박", 0, 0, 0);
  const deleted = matchBubbleWords("", first.consumed, first.hits, 0);
  assert.deepEqual(deleted, { consumed: 0, hits: 1, draft: "", target: "참외" });
  assert.deepEqual(matchBubbleWords("참외", deleted.consumed, deleted.hits, 0),
    { consumed: 2, hits: 2, draft: "", target: "포도" });
});

test("a new round can start at a different row", () => {
  assert.deepEqual(matchBubbleWords("수박", 0, 0, 1), { consumed: 0, hits: 0, draft: "수박", target: "구름" });
  assert.deepEqual(matchBubbleWords("구름햇살바람무", 0, 0, 1), { consumed: 6, hits: 3, draft: "무", target: "무지개" });
});

test("a settled word clears the actual input without a separator and the next word starts at zero", () => {
  const field = {
    value: "수박", selectionStart: 2, selectionEnd: 2, selectionDirection: "none",
    setSelectionRange(start, end, direction) { assert.deepEqual([start, end, direction], [0, 0, "none"]); },
  };
  const first = matchBubbleWords(field.value, 0, 0, 0);
  commitBubbleDraft(field, first.draft);
  assert.equal(field.value, "");
  assert.equal(matchBubbleWords("참외", 0, first.hits, 0).hits, 2);
});

test("removing a settled prefix keeps the next draft and its native selection", () => {
  const prefix = "포도".normalize("NFD");
  const value = prefix + "자두부";
  const field = {
    value, selectionStart: prefix.length + 1, selectionEnd: value.length, selectionDirection: "backward",
    setSelectionRange(start, end, direction) { assert.deepEqual([start, end, direction], [1, 3, "backward"]); },
  };
  commitBubbleDraft(field, "자두부");
  assert.equal(field.value, "자두부");
});
