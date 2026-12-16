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
function load(file) {
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  compileFunction(outputText, ["exports", "require"])(exports, name => imports[name] ??
    (name.startsWith("@/lib/") ? require(`../src/${name.slice(2)}.ts`) : require(name)));
  return exports;
}
imports["@/lib/writing/writing-api"] = load("lib/writing/writing-api.ts");
imports["@/lib/vocabulary/vocabulary-api"] = load("lib/vocabulary/vocabulary-api.ts");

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
