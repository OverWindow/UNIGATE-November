import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { compileFunction } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
let session, effects;
const imports = {
  react: { ...React, useEffect: (setup, deps) => effects.push({ setup, deps }) },
  "next/link": { default: () => null },
  "@/app/providers": { useApp: () => session },
  "@/lib/use-navigation-router": { default: () => ({}) },
  "@/lib/vocabulary/vocabulary-analysis": { createExampleAnalyzer: () => ({ dispose() {} }) },
  "./VocabularyAudio": { default: () => null },
  "./VocabularyExample": { default: () => null },
};
function load(file, overrides = {}) {
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  compileFunction(outputText, ["exports", "require"])(exports, name => overrides[name] ?? imports[name] ??
    (name.startsWith("@/lib/") ? require(`../src/${name.slice(2)}.ts`) : require(name)));
  return exports;
}
imports["@/lib/writing/writing-api"] = load("lib/writing/writing-api.ts");
imports["@/lib/vocabulary/vocabulary-api"] = load("lib/vocabulary/vocabulary-api.ts");

test("study switches each translation independently and looks up words in all three sentences", async t => {
  const calls = [], events = [], slots = [];
  const examples = ["사과", "사과를", "사과는"].map((korean, index) => ({
    korean, translations: { en: "apple", ja: index === 1 ? "  " : "りんご", vi: "táo", "zh-Hans": "苹果", id: "apel" },
  }));
  const word = { id: "10", korean: "사과", meanings: {}, examples };
  const runtime = require("react/jsx-runtime");
  let cursor, controls;
  function capture(renderElement) {
    return (type, props, key) => {
      if (type === "button" || type === "select") controls.push(props);
      return renderElement(type, props, key);
    };
  }
  const overrides = {
    react: { ...imports.react, useRef: value => slots[cursor++] ??= { current: value },
      useState(initial) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = initial;
        return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }];
      },
    },
    "react/jsx-runtime": { ...runtime, jsx: capture(runtime.jsx), jsxs: capture(runtime.jsxs) },
    "react-dom": { createPortal: element => element },
    "@/lib/analytics": { trackEvent: (name, params) => events.push([name, params]) },
    "@/lib/vocabulary/vocabulary-analysis": { createExampleAnalyzer: () => ({
      async analyze(text) {
        return { version: "v" + text, segments: [{ text, start: 0, end: text.length, candidates: [["사과", 1]] }] };
      },
    }) },
  };
  overrides["./VocabularyExample"] = load("components/vocabulary/VocabularyExample.tsx", overrides);
  const Study = load("components/vocabulary/VocabularyStudy.tsx", overrides).default;
  session = { language: "ko", status: "anonymous", user: null };
  globalThis.document = { body: {} };
  t.after(() => { delete globalThis.document; });
  t.mock.method(globalThis, "fetch", async path => {
    if (path.includes("/sets/")) return Response.json({ words: [word], wordCount: 1 });
    calls.push(new URL(path, "https://example.test").searchParams);
    return Response.json({ entries: calls.at(-1).get("surface") === "사과" ? [] : [{ id: "1", senses: [] }] });
  });
  function render() {
    controls = []; effects = []; cursor = 0;
    return renderToStaticMarkup(React.createElement(Study, { id: "8" }));
  }
  render();
  const studyEffects = effects.length;
  for (const { setup } of effects) setup();
  await setImmediate();
  render();
  controls.find(control => control.className === "button vocabulary-reveal").onClick();
  assert.equal(render().match(/lang="en">apple/g)?.length, 3);
  effects[studyEffects].setup();
  await setImmediate();
  for (const [value, text] of [["vi", "táo"], ["zh-Hans", "苹果"], ["id", "apel"], ["ja", "りんご"]]) {
    controls.find(control => control.onChange).onChange({ target: { value } });
    const html = render();
    assert.equal(html.split(`lang="${value}">${text}`).length - 1, value === "ja" ? 2 : 3);
    assert.equal(html.includes("apple"), false);
    assert.equal(html.split("선택한 언어의 번역이 없습니다.").length - 1, value === "ja" ? 1 : 0);
  }
  for (const [index, { korean }] of examples.entries()) {
    controls.filter(control => control.className === "vocabulary-example-word")[index].onClick({ currentTarget: {} });
    render();
    const lookup = effects.at(-1).setup;
    lookup()(); // Discard the first request as in Strict Mode.
    lookup();
    await setImmediate();
    assert.equal(calls.at(-1).get("version"), "v" + korean);
    assert.equal(calls.at(-1).get("surface"), korean);
    assert.equal(calls.at(-1).get("lang"), "ja");
  }
  assert.deepEqual(events.filter(([name]) => name === "select_content").map(([, params]) => params.content_id),
    ["reveal", "vi", "zh-Hans", "id", "ja", "example_1", "example_2", "example_3"]);
  assert.deepEqual(events.filter(([name]) => name === "vocabulary_lookup_result")
    .map(([, params]) => [params.example_number, params.result_count]), [[1, 0], [2, 1], [3, 1]]);
  assert.doesNotMatch(JSON.stringify(events), /사과|りんご|apple/);
});

function mount(Component, refreshSession) {
  let mounted = [];
  return {
    async render(status, user = null) {
      session = { language: "ko", status, user, refreshSession };
      effects = [];
      renderToStaticMarkup(React.createElement(Component, { id: "8" }));
      mounted = effects.map(({ setup, deps }, i) => {
        const previous = mounted[i];
        if (previous && deps.every((value, j) => Object.is(value, previous.deps[j]))) return previous;
        previous?.cleanup?.();
        if (!previous) setup()?.(); // Strict Mode immediately cleans up and repeats the first setup.
        return { deps, cleanup: setup() };
      });
      await setImmediate();
    },
    unmount() { mounted.forEach(effect => effect.cleanup?.()); },
  };
}

test("a persistent writing catalog 401 does not trigger a session refresh loop", async t => {
  const refs = [];
  let cursor;
  t.mock.method(imports.react, "useRef", value => refs[cursor++] ??= { current: value });
  t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 401 }));
  const refresh = t.mock.fn();
  const view = mount(load("components/writing/WritingCatalog.tsx").default, refresh);
  const user = { id: 1 };
  for (const status of ["authenticated", "loading", "authenticated", "anonymous"]) {
    cursor = 0;
    await view.render(status, status === "anonymous" ? null : user);
    assert.equal(refresh.mock.callCount(), 1);
  }
  view.unmount();
});

for (const [page, url] of [
  ["writing/WritingCatalog", "/api/writing/sets/"],
  ["vocabulary/VocabularyStudy", "/api/vocabulary/sets/8/"],
  ["vocabulary/VocabularyQuiz", "/api/vocabulary/sets/8/questions/"],
]) {
  const Component = load(`components/${page}.tsx`).default;
  test(`${page} waits for the session and keeps the same demo's data through deadline changes`, async t => {
    const calls = [];
    t.mock.method(globalThis, "fetch", async path => {
      calls.push(path);
      return Response.json({ sets: [], words: [], questions: [] });
    });
    const view = mount(Component);
    const demo = { id: 1, isDemo: true, plusEndsAt: "2030-01-01T00:00:00Z" };
    await view.render("loading");
    assert.deepEqual(calls, []);
    await view.render("authenticated", demo);
    await view.render("authenticated", { ...demo, plusEndsAt: "2030-01-02T00:00:00Z" });
    assert.deepEqual(calls, [url]);
    await view.render("authenticated", { ...demo, id: 2 });
    assert.deepEqual(calls, [url, url]);
    view.unmount();
  });

  test(`${page} requests once on a ready mount and aborts on exit`, async t => {
    const calls = [];
    t.mock.method(globalThis, "fetch", (path, { signal }) => {
      calls.push({ path, signal });
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    });
    for (const status of ["authenticated", "anonymous", "error"]) {
      const view = mount(Component);
      await view.render(status, status === "authenticated" ? { id: 1, plusEndsAt: null } : null);
      assert.deepEqual(calls.map(call => call.path), [url]);
      const { signal } = calls.pop();
      assert.equal(signal.aborted, false);
      view.unmount();
      assert.equal(signal.aborted, true);
    }
  });
}
