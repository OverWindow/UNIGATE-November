import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { GA_MEASUREMENT_ID, GA_READY_EVENT, observeExamStats } from "../src/lib/analytics.ts";

const dataUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const source = await readFile(new URL("../src/components/pbt/PbtQuestion.tsx", import.meta.url), "utf8");
let code = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;
for (const [name, url] of Object.entries({
  "react": import.meta.resolve("react"),
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  "@/app/providers": dataUrl('export const useApp = () => ({ language: "en" });'),
  "@/lib/exam/pbt-content": new URL("../src/lib/exam/pbt-content.ts", import.meta.url).href,
  "@/lib/exam/pbt-api": dataUrl("export const answerText = () => '';"),
  "./SentenceOrderQuestion": dataUrl("export default () => null;"),
})) code = code.replaceAll(JSON.stringify(name), JSON.stringify(url));
const { default: PbtQuestion } = await import(dataUrl(code));

test("only reviewed questions show stats, with separate values for no data and zero percent", () => {
  const render = (stats, review = true) => renderToStaticMarkup(createElement(PbtQuestion, { review, question: {
    stats, position: 1, prompt: "example", choices: ["1", "2", "3", "4"], visuals: {},
    selectedOption: 1, correctAnswer: 2,
  } }));
  assert.doesNotMatch(render(null), /Overall correct rate/);
  assert.doesNotMatch(render({ correctRate: 75, responseCount: 4, irtDifficulty: 0 }, false), /Overall correct rate/);
  assert.match(render({ correctRate: null, responseCount: 0, irtDifficulty: null }), /No responses/);
  const zero = render({ correctRate: 0, responseCount: 1, irtDifficulty: null });
  assert.match(zero, /<dd>0%<\/dd>/);
  assert.doesNotMatch(zero, /1PL difficulty/);
  const estimated = render({ correctRate: 75, responseCount: 4, irtDifficulty: 0 });
  assert.match(estimated, /<dd>75%<\/dd>/);
  assert.match(estimated, /<dt>1PL difficulty within this group<\/dt><dd>0\.00<\/dd>/);
});

test("GA4 records one visible result, excluding the actual attempt URL and all responses", t => {
  const browser = new EventTarget();
  browser.location = new URL("https://example.test/ibt/attempts/private-id/result?query=private#token=secret");
  let notify;
  const observed = [];
  class Observer {
    constructor(callback) { notify = callback; }
    observe(element) { observed.push(element); }
    disconnect() {}
  }
  globalThis.window = browser;
  globalThis.IntersectionObserver = Observer;
  t.after(() => { delete globalThis.window; delete globalThis.IntersectionObserver; });
  const panels = [1, 2, 3];
  const root = { querySelectorAll: () => panels };
  const events = [];
  let tracked = 0;
  const cancel = observeExamStats(root, "ibt", "reading", () => tracked++);
  assert.deepEqual(observed, panels);
  notify([{ isIntersecting: false }]);
  assert.equal(tracked, 0);
  notify([{ isIntersecting: true }]);
  browser.gtag = (...args) => events.push(args);
  browser.dispatchEvent(new Event(GA_READY_EVENT));
  notify([{ isIntersecting: true }]);
  assert.equal(tracked, 1);
  assert.deepEqual(events, [["event", "view_item_stats", {
    exam_format: "ibt", section: "reading", page_location: "https://example.test/ibt/attempts/result",
    page_referrer: "", send_to: GA_MEASUREMENT_ID,
  }]]);
  cancel();
});
