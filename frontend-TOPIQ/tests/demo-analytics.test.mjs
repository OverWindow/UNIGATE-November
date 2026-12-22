import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { compileFunction } from "node:vm";
import * as React from "react";
import ts from "typescript";
import * as analytics from "../src/lib/analytics.ts";
import * as paths from "../src/lib/locale-path.ts";
import * as landing from "../src/lib/landing-content.ts";
import * as auth from "../src/lib/auth/auth-content.ts";

const require = createRequire(import.meta.url);
const disabledKey = `ga-disable-${analytics.GA_MEASUREMENT_ID}`;
function component(file, mocks) {
  const source = readFileSync(new URL(`../src/${file}.tsx`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const imports = { "@/lib/analytics": analytics, "@/lib/locale-path": paths, ...mocks };
  const exports = {};
  compileFunction(outputText, ["exports", "require"])(exports, name => imports[name] ?? require(name));
  return exports.default;
}

beforeEach(() => {
  globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
});
afterEach(() => {
  analytics.setSessionAnalyticsBlocked(false);
  delete globalThis.window;
});

test("the tag waits for session resolution and stays off for demos and password links", () => {
  const session = { status: "loading", user: null };
  let path = "/";
  const SiteAnalytics = component("components/SiteAnalytics", {
    "@/app/providers": { useApp: () => session },
    "next/navigation": { usePathname: () => path },
    "next/script": { default: () => null },
  });
  assert.equal(SiteAnalytics(), null);
  session.status = "error";
  assert.equal(SiteAnalytics(), null);
  session.status = "anonymous";
  assert.ok(SiteAnalytics());
  session.status = "authenticated";
  session.user = { isDemo: true };
  assert.equal(SiteAnalytics(), null);
  session.user = { isDemo: false };
  assert.ok(SiteAnalytics());
  for (const language of ["en", "zh", "vi"]) {
    path = paths.localizedPath("/password/confirm", language);
    assert.equal(SiteAnalytics(), null);
  }
});

test("language selections track only a change, keep the current page and protect unfinished work", () => {
  const calls = [], visits = [];
  let selected;
  const session = { language: "zh", status: "anonymous", user: null, setLanguage(code) { selected = code; } };
  window.gtag = (...args) => calls.push(args);
  window.location = { origin: "https://topiq.test", pathname: "/zh/plans", search: "?page=2", hash: "#details",
    assign: url => visits.push(url) };
  const Header = component("components/SiteHeader", {
    "@/app/settings/ability/title": require("../src/app/settings/ability/title.ts"),
    react: { ...React, useEffect() {}, useRef: () => ({}), useState: value => [value, () => {}] },
    "next/image": { default: () => null }, "next/link": { default: () => null },
    "next/navigation": { usePathname: () => window.location.pathname },
    "@/app/providers": { useApp: () => session },
    "@/lib/use-navigation-router": { default: () => ({}) },
    "@/lib/landing-content": landing, "@/lib/auth/auth-content": auth, "@/lib/demo-content": {},
  });
  function buttons(element) {
    if (!element?.props) return [];
    if (element.props.id === "language-options") return element.props.children;
    return React.Children.toArray(element.props.children).flatMap(buttons);
  }
  function select(tag) {
    const options = buttons(Header({}));
    assert.deepEqual(options.map(option => option.props.lang), ["ko", "en", "id", "zh-Hans", "vi"]);
    options.find(option => option.props.lang === tag).props.onClick();
  }
  select("zh-Hans");
  assert.deepEqual(calls, []);
  select("vi");
  assert.equal(selected, "vi");
  assert.deepEqual(visits, ["/vi/plans?page=2#details"]);
  assert.deepEqual(calls, [["event", "select_content", { content_type: "language", content_id: "vi",
    previous_language: "zh", page_location: "https://topiq.test/zh", page_referrer: "", send_to: analytics.GA_MEASUREMENT_ID }]]);
  session.language = "vi";
  window.location.pathname = "/vi/password/confirm";
  select("zh-Hans");
  assert.equal(selected, "zh");
  assert.equal(calls.length, 1);
  const inProgress = ["/vi/pbt/attempts/1", "/vi/ibt/attempts/2", "/vi/writing/sets/3", "/vi/verify-email",
    "/vi/vocabulary/sets/4", "/vi/vocabulary/sets/4/quiz"];
  for (const path of inProgress) {
    window.location.pathname = path;
    select("zh-Hans");
  }
  assert.equal(visits.length, 1);
  assert.equal(calls.length, 1 + inProgress.length);
  assert.ok(!JSON.stringify(calls).includes("attempts"));
});

test("session blocking suppresses a loaded tag, pending client IDs and demo events", async () => {
  const calls = [];
  window.gtag = (...args) => calls.push(args);
  const pending = analytics.getAnalyticsClientId();
  analytics.setSessionAnalyticsBlocked(true);
  assert.equal(window[disabledKey], true);
  calls.shift()[3]("123.456");
  assert.equal(await pending, undefined);
  assert.equal(await analytics.getAnalyticsClientId(), undefined);
  analytics.trackEvent("view_item_stats", {});
  assert.deepEqual(calls, []);
  analytics.setSessionAnalyticsBlocked(false);
  analytics.trackEvent("view_item_stats", {});
  assert.deepEqual(calls, [["event", "view_item_stats", { send_to: analytics.GA_MEASUREMENT_ID }]]);

  window[disabledKey] = true;
  analytics.setSessionAnalyticsBlocked(true);
  analytics.setSessionAnalyticsBlocked(false);
  assert.equal(window[disabledKey], true);
});

test("demo login, edits on focus, server extension at expiry and logout keep analytics in sync", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });
  const demo = seconds => ({ id: 1, isDemo: true, plusEndsAt: new Date(seconds * 1000).toISOString() });
  let serverUser = null;
  const reads = [];
  const state = [];
  let cursor, cleanup;
  // Capture the provider's state and run just the demo session effect on each render.
  const Providers = component("app/providers", {
    "@/lib/auth/auth-api": {
      getSession: async notBefore => { reads.push(notBefore); return { user: serverUser, isTestEnvironment: true }; },
      signIn: async () => serverUser, signOut: async () => {},
    },
    "@/lib/writing/writing-api": {},
    react: {
      ...React, useCallback: fn => fn, useMemo: fn => fn(),
      useRef: initial => state[cursor++] ??= { current: initial },
      useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], next => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
      },
      useEffect(setup, deps) { if (deps.some(value => value?.isDemo)) cleanup = setup(); },
    },
  });
  function render() {
    cleanup?.();
    cleanup = undefined;
    cursor = 0;
    return Providers({ initialLanguage: "ko" }).props.value;
  }
  await render().refreshSession();
  assert.equal(render().status, "anonymous");
  assert.equal(render().isTestEnvironment, true);
  reads.length = 0;
  serverUser = demo(10);
  await render().login();
  assert.equal(render().isTestEnvironment, true);
  assert.equal(window[disabledKey], true);
  render().updatePlan(1, null);
  assert.deepEqual(render().user, demo(10));
  serverUser = demo(5);
  for (let i = 0; i < 5; i++) window.dispatchEvent(new Event("focus"));
  await setImmediate();
  assert.equal(reads.length, 1);
  assert.deepEqual(render().user, demo(5));
  serverUser = demo(30);
  window.dispatchEvent(new Event("focus"));
  assert.equal(reads.length, 1);
  t.mock.timers.tick(5000);
  await setImmediate();
  assert.deepEqual(reads, [0, 5000], "expiry bypasses the focus interval and pre-expiry reads");
  assert.deepEqual(render().user, demo(30));
  assert.equal(window[disabledKey], true);
  serverUser = null;
  t.mock.timers.tick(25000);
  await setImmediate();
  assert.equal(render().status, "anonymous");
  assert.equal(window[disabledKey], undefined);
  serverUser = demo(120);
  await render().refreshSession();
  assert.equal(window[disabledKey], true);
  render();
  window.dispatchEvent(new Event("focus"));
  await setImmediate();
  const count = reads.length;
  t.mock.timers.tick(29_999);
  window.dispatchEvent(new Event("focus"));
  assert.equal(reads.length, count);
  t.mock.timers.tick(1);
  window.dispatchEvent(new Event("focus"));
  await setImmediate();
  assert.equal(reads.length, count + 1);
  await render().logout();
  assert.equal(render().user, null);
  assert.equal(render().isTestEnvironment, true);
  assert.equal(window[disabledKey], undefined);
});
