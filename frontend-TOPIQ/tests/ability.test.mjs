import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { compileFunction } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { abilityCopy } from "../src/app/settings/ability/copy.ts";
import { gradeText, projection, thresholds } from "../src/app/settings/ability/projection.ts";
import { abilityTitle } from "../src/app/settings/ability/title.ts";
import { languages, localizedPath } from "../src/lib/locale-path.ts";

const require = createRequire(import.meta.url);
const topik = { scoreSum: 112, minGrade: 3, maxGrade: 4 };
const skill = {
  status: "completed", level: 58, initialLevel: 45, band: "standard", answeredCount: 14,
  expectedScore: 56, recommendedExamId: "fixture", updatedAt: "2026-12-18T00:00:00Z",
};
const account = { reading: skill, listening: { ...skill, initialLevel: 63 }, topik };
const empty = {
  status: "not_started", level: null, initialLevel: null, band: null, answeredCount: 0,
  expectedScore: null, recommendedExamId: null, updatedAt: null,
};

test("writing scenarios preserve the server range, handle every threshold and never predict TOPIK I", () => {
  assert.deepEqual(projection(topik, ""), { minGrade: 3, maxGrade: 4, minScore: 142, maxScore: 172 });
  for (const [total, grade] of [[0, 0], [119, 0], [120, 3], [149, 3], [150, 4], [189, 4],
    [190, 5], [229, 5], [230, 6], [300, 6]]) {
    const scoreSum = Math.min(200, total);
    assert.deepEqual(projection({ ...topik, scoreSum }, String(total - scoreSum)),
      { minGrade: grade, maxGrade: grade, minScore: total, maxScore: total });
  }
  for (const value of ["-1", "101", "0.5", "  ", "9e1", "1a"]) assert.equal(projection(topik, value), null);
});

function component(path, imports) {
  const source = readFileSync(new URL(`../src/${path}.tsx`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  compileFunction(outputText, ["exports", "require"])(exports, name => {
    if (name in imports) return imports[name];
    if (name.startsWith("@/lib/")) return require(`../src/${name.slice(2)}.ts`);
    return require(name);
  });
  return exports.default;
}

const link = { default: ({ href, children }) => React.createElement("a", { href }, children) };
class PbtError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}
afterEach(() => { delete globalThis.window; });

function dashboard({ user = { id: 1 }, language = "ko", claim = false, saved = account, claimed = saved, isTestEnvironment = false } = {}) {
  const calls = [], events = [], effects = [], slots = [];
  let cursor, input, reset;
  const runtime = require("react/jsx-runtime");
  globalThis.window = { location: new URL("https://example.invalid/settings/ability?placement=1#private"), gtag() {} };
  const imports = {
    "react/jsx-runtime": {
      ...runtime,
      jsx(type, props, key) {
        if (type === "input") input = props.onChange;
        return runtime.jsx(type, props, key);
      },
      jsxs(type, props, key) {
        if (type === "button") reset = props.onClick;
        return runtime.jsxs(type, props, key);
      },
    },
    react: {
      useEffect: effect => effects.push(effect),
      useRef: value => slots[cursor++] ??= { current: value },
      useState(value) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = value;
        return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; }];
      },
    },
    "next/link": link,
    "@/app/providers": { useApp: () => ({ user, language, isTestEnvironment, status: user ? "authenticated" : "anonymous" }) },
    "@/lib/analytics": { trackEvent: (...args) => events.push(args) },
    "@/lib/exam/pbt-api": {
      PbtError,
      async getAbilities() { calls.push("get"); return saved; },
      async claimReadingTest() { calls.push("claim"); if (claimed instanceof Error) throw claimed; return claimed; },
    },
    "./copy": { abilityCopy }, "./projection": { gradeText, projection, thresholds }, "./ability.module.css": { default: {} },
  };
  const Dashboard = component("app/settings/ability/AbilityDashboard", imports);
  function render() {
    cursor = effects.length = 0;
    return renderToStaticMarkup(React.createElement(Dashboard, { claim }));
  }
  async function load() {
    render();
    const [read] = effects;
    read()();
    read();
    await setImmediate();
    const html = render();
    effects[1]();
    return html;
  }
  return { render, load, calls, events, change: value => input({ target: { value } }), reset: () => reset() };
}

test("the account menu and settings list have localized skills links except for demo accounts", async () => {
  const session = { status: "authenticated", user: { id: 5 } };
  const imports = {
    "next/link": link, "next/image": { default: () => null },
    "next/navigation": { usePathname: () => "/settings" },
    "@/app/providers": { useApp: () => session }, "@/app/settings/ability/title": { abilityTitle },
    "@/lib/use-navigation-router": { default: () => ({}) },
    "@/lib/seo": { requestLanguage: async () => session.language },
  };
  imports["./SettingsLinks"] = { default: component("app/settings/SettingsLinks", imports) };
  const Settings = component("app/settings/page", imports);
  const Header = component("components/SiteHeader", imports);
  for (const { code } of languages) {
    session.language = code;
    for (const [demo, testSite] of [[false, false], [true, false], [false, true], [true, true]]) {
      session.user.isDemo = demo;
      session.isTestEnvironment = testSite;
      const header = renderToStaticMarkup(React.createElement(Header));
      const settings = renderToStaticMarkup(await Settings());
      for (const html of [header, settings]) {
        assert.equal(html.includes('href="' + localizedPath("/settings/ability", code) + '"'), !demo);
        assert.equal(html.includes(abilityTitle[code]), !demo);
      }
      assert.equal(header.includes('href="' + localizedPath("/plans", code) + '"'), !demo && !testSite);
      for (const page of ["password", "subscription", "refunds"]) {
        assert.equal(settings.includes('href="' + localizedPath("/settings/" + page, code) + '"'), !demo && !testSite);
      }
      assert.ok(settings.includes('href="' + localizedPath("/settings/exam-history", code) + '"'));
    }
  }
});

test("signed-out and demo views do not fetch personal data and all locales preserve the login return", () => {
  for (const { code } of languages) {
    assert.ok(abilityTitle[code]);
    assert.deepEqual(Object.keys(abilityCopy[code]).sort(), Object.keys(abilityCopy.ko).sort());
    const anonymous = dashboard({ user: null, language: code, claim: true });
    const html = anonymous.render();
    for (const path of ["/login", "/signup"]) {
      assert.ok(html.includes(localizedPath(path, code) + "?next=" + encodeURIComponent(localizedPath("/settings/ability?placement=1", code))));
    }
    assert.deepEqual(anonymous.calls, []);
    const testSite = dashboard({ user: null, language: code, claim: true, isTestEnvironment: true });
    const testHtml = testSite.render();
    assert.ok(testHtml.includes(abilityCopy[code].claimLogin));
    assert.ok(testHtml.includes(localizedPath("/login", code) + "?next="));
    assert.ok(!testHtml.includes("/signup"));
    const demo = dashboard({ user: { isDemo: true }, language: code, claim: true });
    assert.ok(demo.render().includes(abilityCopy[code].demo));
    assert.deepEqual(demo.calls, []);
  }
});

test("a reading-only guest result stays visible after switching to combined tests", async () => {
  const guestResult = { reading: { level: 67, band: "challenge" }, listening: null, topik: null };
  const page = dashboard({ claim: true, claimed: { ...account, guestResult } });
  const guest = (await page.load()).split("내 계정 기록")[0];
  assert.match(guest, /이번 비회원 진단.*Lv\. 67/);
  assert.doesNotMatch(guest, /듣기|TOPIK II/);
});

test("the claim is sent once, retaining both guest and saved results and safe analytics", async () => {
  const guestResult = { ...account, reading: { ...skill, level: 41 } };
  const page = dashboard({ claim: true, claimed: { ...account, guestResult } });
  const html = await page.load();
  assert.deepEqual(page.calls, ["claim"]);
  assert.match(html, /TOPIK II PBT 예상 급수/);
  assert.match(html, /이번 비회원 진단.*Lv\. 41.*내 계정 기록.*3급 – 4급.*142–172.*\+13.*-5/);
  assert.doesNotMatch(html, /추천 난이도|표준|(?:읽기|듣기) 1회 연습|\/pbt\?section=/);
  assert.equal(html.match(/예상 점수/g)?.length, 2);
  assert.equal(html.match(/최근 반영 \d/g)?.length, 2);
  page.change("7");
  assert.match(page.render(), /3급 미만/);
  page.change("80");
  assert.match(page.render(), /5급.*192/);
  page.change("101");
  assert.match(page.render(), /aria-invalid="true"/);
  page.reset();
  assert.match(page.render(), /3급 – 4급/);
  assert.deepEqual(page.events.map(([name, params]) => [name, params.content_id]), [
    ["view_abilities", undefined], ["select_content", "writing"], ["select_content", "reset"],
  ]);
  for (const [, params] of page.events) {
    assert.equal(params.page_location, "https://example.invalid/settings/ability");
    assert.equal(params.page_referrer, "");
    assert.ok(Object.keys(params).every(key => ["content_type", "content_id", "page_location", "page_referrer"].includes(key)));
  }
});

test("expired claims retrieve the saved reading level and offer listening without fabricating a grade", async () => {
  const page = dashboard({ language: "en", claim: true, claimed: new PbtError("placement_expired", 409),
    saved: { reading: skill, listening: empty, topik: null } });
  const html = await page.load();
  assert.deepEqual(page.calls, ["claim", "get"]);
  assert.ok(html.includes(abilityCopy.en.expired));
  assert.match(html, /\/en\/pbt\?diagnose=1#reading-level.*Continue test.*Lv\.<\/small> 58/);
  assert.doesNotMatch(html, /writing-score|NaN|Below Level 3/);
});

test("first use starts a diagnosis and unexpected claim failures never fall back to the saved account", async () => {
  const first = dashboard({ saved: { reading: empty, listening: empty, topik: null } });
  assert.match(await first.load(), /무료 레벨 테스트/);
  assert.deepEqual(first.calls, ["get"]);
  const failed = dashboard({ claim: true, claimed: new PbtError("placement_unavailable", 503) });
  assert.match(await failed.load(), /role="alert"/);
  assert.deepEqual(failed.calls, ["claim"]);
  assert.deepEqual(failed.events, []);
});
