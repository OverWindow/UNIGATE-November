import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server.js";
import referenceInfo from "next/dist/shared/lib/server-reference-info.js";
import { proxy } from "../src/proxy.ts";
import { alternateUrls, languageTag, localizedPath, unlocalizedPath, isPasswordConfirmPath } from "../src/lib/locale-path.ts";

const origin = "https://topiq.test";

test("language rewrites preserve the original loopback origin and navigation query", () => {
  const url = "http://127.0.0.1:3001/vi/plans?_rsc=fixture";
  const { nextUrl, headers, method } = new NextRequest(url);
  const response = proxy({ nextUrl, url, headers, method });
  assert.equal(response.headers.get("x-middleware-rewrite"), "http://127.0.0.1:3001/plans?_rsc=fixture");
  assert.equal(response.headers.get("x-middleware-request-x-topiq-locale"), "vi");
});

test("localized page links, crawler rules and SEO alternates match the proxy for all five languages", () => {
  const urls = alternateUrls("/plans");
  assert.deepEqual(Object.keys(urls), ["ko-KR", "en", "id", "zh-Hans", "vi"]);
  for (const code of ["ko", "en", "id", "zh", "vi"]) {
    const prefix = code === "ko" ? "" : "/" + code;
    assert.equal(languageTag(code), code === "zh" ? "zh-Hans" : code);
    assert.equal(new URL(urls[code === "ko" ? "ko-KR" : languageTag(code)]).pathname, prefix + "/plans");
    assert.ok(isPasswordConfirmPath(prefix + "/password/confirm/"));
    for (const path of ["/", "/plans", "/vocabulary/sets/2"]) {
      const translated = localizedPath(path, code);
      assert.equal(unlocalizedPath(translated), path);
      const response = proxy(new NextRequest(origin + translated + "?page=1"));
      assert.equal(response.headers.get("x-middleware-request-x-topiq-locale"), code);
      if (prefix) assert.equal(response.headers.get("x-middleware-rewrite"), origin + path + "?page=1");
    }
    const crawler = proxy(new NextRequest(origin + prefix + "/signup", { headers: { "user-agent": "meta-externalagent/1.1" } }));
    assert.equal(crawler.status, 403);
  }
  assert.equal(unlocalizedPath("/vi?tab=1#intro"), "/?tab=1#intro");
  for (const path of ["/video", "/zh-Hans", "/identifier"]) {
    assert.equal(unlocalizedPath(path), path);
    assert.equal(proxy(new NextRequest(origin + path)).headers.get("x-middleware-request-x-topiq-locale"), "ko");
  }
});

test("malformed action POSTs return 400 and emit only one safe summary per request", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  for (const id of ["x", "0", "", "a".repeat(41), "b".repeat(43)]) {
    const response = proxy(new NextRequest(origin + "/en/pbt/attempts/private-id?token=private-query", {
      method: "POST",
      headers: {
        "Next-Action": id, origin: "https://private.test", cookie: "session=private-cookie",
        "user-agent": "private-agent", "x-forwarded-for": "192.0.2.1",
      },
      body: "private-body",
    }));
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("x-nextjs-action-not-found"), "1");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(await response.text(), "Invalid Server Action request.");
    assert.equal(warn.mock.callCount(), 1);
    const [line] = warn.mock.calls[0].arguments;
    assert.equal(warn.mock.calls[0].arguments.length, 1);
    assert.equal(line.includes("\n"), false);
    assert.deepEqual(JSON.parse(line), {
      event: "topiq.invalid_server_action", ip: "192.0.2.xxx", userAgent: "other",
      method: "POST", section: "pbt", locale: "en",
      actionIdLength: id.length, hasOrigin: true, status: 400,
    });
    warn.mock.resetCalls();
  }
});

test("action logs mask the first forwarded address and allow only known agent families", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const cases = [
    ["203.0.113.42, 192.0.2.9", "python-requests/2.32 private", "203.0.113.xxx", "python-requests"],
    ["::ffff:192.0.2.88", "curl/8.0", "192.0.2.xxx", "curl"],
    ["::FFFF:c000:0258", "Go-http-client/1.1", "192.0.2.xxx", "go-http-client"],
    ["2001:0DB8:ABCD:1234:5678:9abc:def0:1234", "Mozilla/5.0 Firefox/132.0", "2001:db8:abcd::/48", "Firefox"],
    ["2001:db8::42", "Googlebot/2.1", "2001:db8:0::/48", "bot"],
    ["::1", "meta-externalagent/1.1", "0:0:0::/48", "bot"],
    ["fe80::1234%private", "private-agent", null, "other"],
    ["invalid, 203.0.113.42", "curl-private/1.0", null, "other"],
    ["192.0.2.55/private", "private".repeat(300), null, "other"],
  ];
  for (const [forwarded, agent, ip, userAgent] of cases) {
    const response = proxy(new NextRequest(origin, {
      method: "POST", headers: { "next-action": "x", "x-forwarded-for": forwarded, "user-agent": agent },
    }));
    assert.equal(response.status, 400);
    const [line] = warn.mock.calls.at(-1).arguments;
    const entry = JSON.parse(line);
    assert.equal(entry.ip, ip);
    assert.equal(entry.userAgent, userAgent);
    assert.ok(!line.includes(forwarded) && !line.includes(agent));
  }
  assert.equal(warn.mock.callCount(), cases.length);
});

test("unrecognized paths never appear in logs", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  for (const [path, section, locale] of [["/private-path", "other", "ko"], ["/id", "home", "id"]]) {
    proxy(new NextRequest(origin + path, { method: "POST", headers: { "next-action": "x" } }));
    const entry = JSON.parse(warn.mock.calls.at(-1).arguments[0]);
    assert.equal(entry.section, section);
    assert.equal(entry.locale, locale);
    assert.equal(entry.hasOrigin, false);
    assert.equal(entry.ip, null);
    assert.equal(entry.userAgent, null);
  }
});

test("normal routing, candidates of the installed Next.js ID length and crawler rules are preserved", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const page = proxy(new NextRequest(origin + "/", { headers: { "next-action": "x" } }));
  assert.equal(page.headers.get("x-middleware-next"), "1");
  assert.equal(page.headers.get("x-middleware-request-x-topiq-locale"), "ko");
  const form = proxy(new NextRequest(origin + "/login", { method: "POST" }));
  assert.equal(form.headers.get("x-middleware-next"), "1");
  const action = proxy(new NextRequest(origin + "/id/writing", {
    method: "POST", headers: { "next-action": "a".repeat(referenceInfo.SERVER_REFERENCE_ID_LENGTH) },
  }));
  assert.equal(action.headers.get("x-middleware-rewrite"), origin + "/writing");
  assert.equal(action.headers.get("x-middleware-request-x-topiq-locale"), "id");
  const crawler = proxy(new NextRequest(origin + "/en/login", { headers: { "user-agent": "meta-externalagent/1.1" } }));
  assert.equal(crawler.status, 403);
  assert.equal(warn.mock.callCount(), 0);
});
