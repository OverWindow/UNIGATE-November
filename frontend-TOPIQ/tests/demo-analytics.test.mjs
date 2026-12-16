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
  path = "/en/password/confirm";
  assert.equal(SiteAnalytics(), null);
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
  let serverUser = demo(10);
  const reads = [];
  const state = [];
  let cursor, cleanup;
  // Capture the provider's state and run just the demo session effect on each render.
  const Providers = component("app/providers", {
    "@/lib/auth/auth-api": {
      getSession: async notBefore => { reads.push(notBefore); return serverUser; },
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
  await render().login();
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
  assert.equal(window[disabledKey], undefined);
});
