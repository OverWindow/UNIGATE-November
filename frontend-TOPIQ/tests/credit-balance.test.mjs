import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { compileFunction } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const originalFetch = globalThis.fetch;
const balance = { available: 73, balance: 83, reserved: 10 };
const price = { priceId: "price_test_topiq", amount: 6700, currency: "krw", credits: 1000 };
const languagePaths = [["ko", ""], ["en", "/en"], ["id", "/id"], ["zh", "/zh"], ["vi", "/vi"]];
let path, session, requests, effects, search, plansDialog;

// Render actual component trees and run their mount effects without a browser.
const imports = {
  react: {
    ...React,
    useEffect: setup => effects.push(setup),
    useRef: value => React.useRef(value === null && plansDialog ? plansDialog : value),
  },
  "next/navigation": { usePathname: () => path, useSearchParams: () => search, useRouter: () => ({}) },
  "next/image": { default: () => null },
  "next/link": { default: ({ href, children, "data-plans-checkout": checkout, "aria-current": current }) =>
    React.createElement("a", { "data-plans-checkout": checkout, href, "aria-current": current }, children) },
  "@/app/providers": { useApp: () => session },
  "@/app/settings/ability/copy": require("../src/app/settings/ability/copy.ts"),
  "@/app/settings/ability/projection": require("../src/app/settings/ability/projection.ts"),
  "@/app/settings/ability/title": require("../src/app/settings/ability/title.ts"),
  "@/lib/seo": { requestLanguage: async () => session.language },
  "@/lib/use-navigation-router": { default: () => ({}) },
};
function load(relativePath) {
  const source = readFileSync(new URL(`../src/${relativePath}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } });
  const exports = {};
  compileFunction(outputText, ["exports", "require"])(exports, name => {
    if (name in imports) return imports[name];
    if (name.startsWith("@/lib/")) return require(`../src/${name.slice(2)}.ts`);
    return require(name);
  });
  return exports;
}
const writingApi = load("lib/writing/writing-api.ts");
imports["@/lib/writing/writing-api"] = writingApi;
const { default: SiteHeader } = load("components/SiteHeader.tsx");
imports["./PlanOffers"] = load("components/credits/PlanOffers.tsx");
imports["./PaymentNoticeDialog"] = load("components/credits/PaymentNoticeDialog.tsx");
imports["./PlanChangeControls"] = load("components/credits/PlanChangeControls.tsx");
imports["@/components/credits/PlanChangeControls"] = imports["./PlanChangeControls"];
imports["./TrialConsent"] = load("components/credits/TrialConsent.tsx");
const { default: CreditPurchase } = load("components/credits/CreditPurchase.tsx");
imports["./CreditPurchase"] = { default: CreditPurchase };
imports["./BillingContactDialog"] = load("components/credits/BillingContactDialog.tsx");
imports["./PaymentHistory"] = load("components/credits/PaymentHistory.tsx");
const { default: RefundSettings } = load("components/credits/RefundSettings.tsx");
imports["./CopyEmailAddress"] = load("app/settings/contact/CopyEmailAddress.tsx");
const { default: ContactPage } = load("app/settings/contact/page.tsx");
const { default: SubscriptionSettings, SubscriptionSummary } = load("app/settings/subscription/SubscriptionSettings.tsx");
imports["../csrf"] = require("../src/lib/csrf.ts");
imports["@/lib/auth/auth-api"] = load("lib/auth/auth-api.ts");
const { default: PasswordRequestForm } = load("components/auth/PasswordRequestForm.tsx");
const { default: PasswordConfirmForm } = load("components/auth/PasswordConfirmForm.tsx");
imports["@/lib/exam/pbt-api"] = load("lib/exam/pbt-api.ts");
const { default: ExamHistory } = load("app/settings/exam-history/ExamHistory.tsx");
imports["@/app/settings/exam-history/ExamHistory"] = { default: ExamHistory };
imports["../SiteHeader"] = imports["../SiteFooter"] = { default: () => null };
imports["@/components/SiteHeader"] = imports["@/components/SiteFooter"] = { default: () => null };
imports["../open-source-licenses/licenses.css"] = imports["./credits.css"] = {};
imports["@/components/PolicyDocument"] = load("components/PolicyDocument.tsx");
const { default: TermsPage } = load("app/terms/page.tsx");
const { default: PrivacyPage } = load("app/privacy/page.tsx");
const { default: OpenSourceLicenses } = load("components/OpenSourceLicenses.tsx");
imports["./PbtQuestion"] = { default: () => null };
imports["./ListeningPlayer"] = load("components/pbt/ListeningPlayer.tsx");
imports["./ReadingLevel"] = load("components/pbt/ReadingLevel.tsx");
const { default: PbtCatalog } = load("components/pbt/PbtCatalog.tsx");
imports["./SettingsLinks"] = load("app/settings/SettingsLinks.tsx");
const { default: SettingsPage } = load("app/settings/page.tsx");
const { default: CreditsAccount } = load("components/credits/CreditsAccount.tsx");
imports["@/components/credits/CreditsAccount"] = { default: CreditsAccount };
const { generateMetadata: creditMetadata } = load("app/credits/page.tsx");
const { default: PlansAccount } = load("components/credits/PlansAccount.tsx");
const { default: WritingCreditBadge } = load("components/writing/WritingCreditBadge.tsx");
imports["./ManuscriptEditor"] = load("components/writing/ManuscriptEditor.tsx");
imports["./WritingResultModal"] = { default: () => null };
imports["./WritingAnswer"] = load("components/writing/WritingAnswer.tsx");
const { default: WritingAnswer } = imports["./WritingAnswer"];
imports["./WritingQuestionContent"] = { default: () => null };
imports["./WritingQuestionPreview"] = { default: () => null };
const { default: WritingStudy } = load("components/writing/WritingStudy.tsx");

function mount(...components) {
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null,
    ...components.map(component => React.createElement(component, {}))));
  const cleanups = effects.splice(0).map(setup => setup());
  return { html, unmount: () => cleanups.forEach(cleanup => cleanup?.()) };
}

function capturePaymentButtons(t) {
  const clicks = {};
  const runtime = require("react/jsx-runtime");
  const { jsx, jsxs } = runtime;
  t.mock.method(runtime, "jsx", (type, props, key) => {
    if (type === "button") clicks[props.children] = props.onClick;
    return jsx(type, props, key);
  });
  t.mock.method(runtime, "jsxs", (type, props, key) => {
    if (type === "dialog" && props.className === "billing-contact-dialog") {
      props.ref.current = {
        open: false,
        querySelector: () => null,
        showModal() { this.open = true; },
        close() { this.open = false; },
      };
    }
    return jsxs(type, props, key);
  });
  return clicks;
}

beforeEach(() => {
  effects = [];
  plansDialog = null;
  search = new URLSearchParams();
  requests = [];
  globalThis.window = new EventTarget();
  window.location = { href: "https://topiq.example/plans" };
  window.history = { state: null, pushState(state) { this.state = state; } };
  globalThis.document = new EventTarget();
  globalThis.fetch = async (url, options) => {
    requests.push({ url, method: options.method });
    if (url === "/api/credits/price/") return Response.json(price);
    return Response.json(url === "/api/credits/" ? balance : { transactions: [], nextPage: null });
  };
  session = { user: { id: 1 }, status: "authenticated", language: "ko", setLanguage() {}, creditBalance: balance,
    refreshCredits: signal => writingApi.creditsRequest("", signal) };
});
afterEach(() => { delete globalThis.document; delete globalThis.window; globalThis.fetch = originalFetch; });

test("Chinese and Vietnamese policies keep the subscription prices, retention periods and license links", async () => {
  for (const [language, title, license, prices, retention] of [
    ["zh", "我的积分", "开源许可证", ["9,900 韩元", "23,900 韩元", "43,900 韩元"], ["5 年", "3 年"]],
    ["vi", "Điểm của tôi", "Giấy phép nguồn mở", ["9.900 won", "23.900 won", "43.900 won"], ["5 năm", "3 năm"]],
  ]) {
    session.language = language;
    assert.equal((await creditMetadata()).title, title + " | TOPIQ");
    const terms = mount(TermsPage);
    const privacy = mount(PrivacyPage);
    const notices = mount(() => React.createElement(OpenSourceLicenses, { entries: [], bundled: [] }));
    assert.equal(terms.html.match(/<section /g).length, 6);
    assert.equal(privacy.html.match(/<section /g).length, 8);
    for (const price of prices) assert.ok(terms.html.includes(price));
    for (const period of retention) assert.ok(privacy.html.includes(period));
    assert.ok(terms.html.includes(`href="/${language}/open-source-licenses">${license}</a>`));
    assert.ok(notices.html.includes(`<h1>${license}</h1>`));
    assert.doesNotMatch(terms.html + privacy.html + notices.html, /[가-힣]/);
    terms.unmount();
    privacy.unmount();
    notices.unmount();
  }
});

test("only signed-in users request the price; returning guests keep their order when signing in", () => {
  const wallet = mount(CreditsAccount);
  assert.match(wallet.html, /충전 가격을 불러오는 중/);
  assert.doesNotMatch(wallet.html, /결제 내역/);
  assert.deepEqual(requests.filter(call => call.url === "/api/credits/price/"), [{ url: "/api/credits/price/", method: "GET" }]);
  wallet.unmount();
  session.user = null;
  session.status = "anonymous";
  const orderId = "b73071f7-5483-40d7-b61b-3a5ecf8ae60c";
  search = new URLSearchParams({ purchase: orderId });
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const guest = mount(CreditsAccount);
    assert.doesNotMatch(guest.html, /충전 가격/);
    assert.doesNotMatch(guest.html, /결제 내역/);
    assert.ok(guest.html.includes(`href="${prefix}/login?next=${encodeURIComponent(prefix + "/credits?purchase=" + orderId)}"`));
    guest.unmount();
  }
  assert.equal(requests.filter(call => call.url === "/api/credits/price/").length, 1);
});

test("a return from Checkout checks the order before refreshing the wallet, even on a cancel return", async () => {
  const id = "b73071f7-5483-40d7-b61b-3a5ecf8ae60c";
  for (const status of ["pending", "fulfilled", "expired"]) {
    const calls = [];
    globalThis.fetch = async (url, options) => {
      if (url === "/api/credits/price/") return Response.json({}, { status: 503 });
      calls.push([options.method, url]);
      return Response.json({ id, status });
    };
    let refreshes = 0;
    const tree = mount(() => React.createElement(CreditPurchase, {
      userId: 1, returnId: id, cancelled: true, onFulfilled: () => refreshes++,
    }));
    await setImmediate();
    assert.deepEqual(calls, [["GET", `/api/credits/purchases/${id}/?product=credit`]]);
    assert.equal(refreshes, status === "fulfilled" ? 1 : 0);
    tree.unmount();
  }
});

test("returning from card setup or Plus Checkout checks the order silently", async () => {
  const id = crypto.randomUUID();
  for (const [language] of languagePaths) {
    session.language = language;
    for (const trial of [undefined, { status: "awaiting_card" }]) {
      const calls = [];
      globalThis.fetch = async url => {
        calls.push(url);
        return Response.json({ id, status: "pending", trial });
      };
      const page = mount(() => React.createElement(CreditPurchase, {
        userId: 1, returnId: id, cancelled: true, planAccount: null, onPlanRefresh() {},
        onFulfilled: () => assert.fail("An incomplete order should remain pending"),
      }));
      await setImmediate();
      assert.doesNotMatch(page.html, /role="status"/);
      assert.deepEqual(calls, [`/api/credits/purchases/${id}/?product=plan`]);
      page.unmount();
    }
  }
});

function savedCheckout(t, attemptId) {
  return mockSessionStorage(t, "topiq-credit-purchase:1", JSON.stringify({ attemptId, price }));
}

function mockSessionStorage(t, key, value) {
  const storage = new Map([[key, value]]);
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  } });
  t.after(() => {
    if (originalStorage) Object.defineProperty(globalThis, "sessionStorage", originalStorage);
    else delete globalThis.sessionStorage;
  });
  return storage;
}

test("credit and Plus pages each display one shared billing notice", () => {
  const { creditsContent } = require("../src/lib/credits-content.ts");
  for (const [language, { cardIssuerNotice }] of Object.entries(creditsContent)) {
    session.language = language;
    for (const Page of [CreditsAccount, PlansAccount]) {
      const tree = mount(Page);
      assert.equal(tree.html.split(cardIssuerNotice).length - 1, 1);
      assert.match(tree.html, /class="billing-notice"[^>]*><svg/);
      tree.unmount();
    }
  }
});

test("Each Plus card lists benefits and savings and the selected purchase starts once after confirmation", async t => {
  const clicks = capturePaymentButtons(t);
  const plans = [[1, 9900], [3, 23900], [6, 43900]].map(([months, amount]) => ({
    months, amount, currency: "krw", priceId: `price_plan_${months}`, bonusCredits: 400, trialDays: months === 1 ? 7 : 0,
  }));
  const posts = [];
  const checkoutSteps = [];
  window.location = { assign(url) { checkoutSteps.push(url); } };
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    posts.push([url, JSON.parse(options.body)]);
    return Response.json({ id: "order", status: "pending", checkoutUrl: "https://checkout.stripe.com/example" });
  };
  let buy;
  const tree = mount(() => {
    const ui = CreditPurchase({ planAccount: { plans, active: false, currentPlanMonths: null, trialEligible: true }, userId: 1, returnId: null, onFulfilled() {},
      onCheckout() { checkoutSteps.push("checkout"); } });
    const [offers] = React.Children.toArray(ui.props.children);
    buy = offers.props.renderAction(plans[2]).props.onClick;
    return ui;
  });
  const cards = tree.html.match(/<article\b[\s\S]*?<\/article>/g) ?? [];
  const free = cards.shift();
  assert.doesNotMatch(tree.html, /내 구독|구독 관리 및 해지/);
  assert.match(free, /<h2>Free<\/h2>/);
  assert.match(free, /aria-current="true"[\s\S]*?내 플랜/);
  assert.equal((tree.html.match(/내 플랜/g) ?? []).length, 1);
  assert.ok(free.includes("PBT 읽기·듣기 첫 세트 각 1개"));
  assert.ok(free.includes("IBT 읽기·듣기 첫 세트 각 1개"));
  assert.doesNotMatch(free, /<button/);
  assert.equal(cards.length, plans.length);
  for (const [index, { months, amount }] of plans.entries()) {
    const card = cards[index];
    assert.ok(card.includes(`<h2>Plus ${months}개월</h2>`));
    assert.ok(card.includes(amount.toLocaleString("ko")));
    assert.ok(card.includes(`aria-label="Plus ${months}개월 · ${months === 1 ? "7일 무료 체험 시작" : "결제하고 시작"}"`));
    assert.ok(card.includes(months === 1 ? "카드 등록 후 결제 없이 사용 시작, 7일 뒤 자동 결제" : "지금 바로 결제 후 사용 시작"));
    assert.ok(card.includes("모든 모의고사 및 단어장 무제한 열람"));
    assert.ok(card.includes(months === 1 ? "button button-primary" : "button plan-pay-button"));
    assert.equal((card.match(/<li>/g) ?? []).length, 3);
    if (months > 1) assert.ok(card.includes(`월간 결제 대비 ${months === 3 ? 20 : 26}% 절약`));
    else assert.doesNotMatch(card, /월간 결제 대비/);
  }
  assert.doesNotMatch(tree.html, /결제 내역/);
  buy();
  buy();
  assert.equal(posts.length, 0);
  clicks["계속하기"]();
  clicks["계속하기"]();
  await setImmediate();
  assert.equal(posts.length, 1);
  assert.deepEqual(checkoutSteps, ["checkout", "https://checkout.stripe.com/example"]);
  assert.equal(posts[0][0], "/api/plans/purchases/");
  assert.deepEqual(posts[0][1], { attemptId: posts[0][1].attemptId, months: 6, priceId: "price_plan_6" });
  assert.match(posts[0][1].attemptId, /^[\da-f-]{36}$/);
  tree.unmount();
});

test("settings follows plans in the account menu", () => {
  path = "/plans";
  const header = mount(SiteHeader);
  assert.match(header.html, /href="\/credits"[\s\S]*?href="\/plans"[\s\S]*?<span>Plus 요금제<\/span>/);
  assert.match(header.html, /href="\/plans"[\s\S]*href="\/settings"[\s\S]*<span>설정<\/span>/);
  header.unmount();
  session.user = null;
  session.status = "anonymous";
  const id = crypto.randomUUID();
  search = new URLSearchParams({ purchase: id, cancelled: "1" });
  const page = mount(PlansAccount);
  assert.doesNotMatch(page.html, /<h1[^>]*>Plus<\/h1>/);
  assert.equal((page.html.match(/id="plan-card-notice"/g) ?? []).length, 1);
  assert.ok(page.html.indexOf('id="plan-card-notice"') > page.html.lastIndexOf("</article>"));
  assert.ok(page.html.includes(encodeURIComponent(`/plans?purchase=${id}&cancelled=1`)));
  assert.deepEqual(requests, []);
  page.unmount();
});

test("the desktop and mobile menus put localized plans after home and mark the current page", () => {
  for (const [language, prefix, home, plans] of [
    ["ko", "", "홈", "요금제"], ["en", "/en", "Home", "Plans"], ["id", "/id", "Beranda", "Paket"],
    ["zh", "/zh", "首页", "套餐"], ["vi", "/vi", "Trang chủ", "Gói dịch vụ"],
  ]) {
    session.language = language;
    path = `${prefix}/plans`;
    const header = mount(SiteHeader);
    assert.ok(header.html.includes(`href="${prefix}/credits"`));
    const menus = [...header.html.matchAll(/<nav class="(?:desktop|mobile)-navigation"[^>]*>(.*?)<\/nav>/g)];
    assert.equal(menus.length, 2);
    for (const [, links] of menus) {
      assert.ok(links.startsWith(`<a href="${prefix || "/"}">${home}</a><a href="${path}" aria-current="page">${plans}</a>`));
    }
    header.unmount();
  }
});

test("test auth keeps email login and valid email links without Google, mail or password actions", () => {
  const { authContent } = require("../src/lib/auth/auth-content.ts");
  imports["./AuthBackground"] = imports["../LearnerSurveyForm"] = { default: () => null };
  imports["./AuthBackground.module.css"] = { default: {} };
  imports["./GoogleButton"] = { default: () => React.createElement("button", null, "Google") };
  imports["./EmailVerificationRequest"] = load("components/auth/EmailVerificationRequest.tsx");
  imports["./survey-catalog.json"] = { default: require("../src/lib/survey-catalog.json") };
  imports["@/lib/learner-survey"] = load("lib/learner-survey.ts");
  const { default: AuthScreen } = load("components/auth/AuthScreen.tsx");
  const login = () => React.createElement(AuthScreen, { mode: "login" });
  const signup = verification => React.createElement(AuthScreen, { mode: "signup", verification });
  const reset = () => React.createElement(PasswordRequestForm, { purpose: "reset" });
  const events = [];
  window.gtag = (...args) => events.push(args);
  window.location.hash = "#token=fixture";
  window.history.replaceState = () => { window.location.hash = ""; };
  session.user = null;
  for (const status of ["loading", "error"]) {
    session.status = status;
    const pending = mount(login, () => signup(), reset);
    assert.doesNotMatch(pending.html, /<form|Google|forgot-password|href="[^"]*\/signup/);
    pending.unmount();
  }
  session.status = "anonymous";
  session.isTestEnvironment = true;
  for (const [language] of languagePaths) {
    session.language = language;
    const direct = mount(() => signup(), () => signup({ googleFlow: "fixture" }), reset, PasswordConfirmForm,
      () => React.createElement(PasswordRequestForm, { purpose: "change" }));
    assert.equal(direct.html.split(authContent[language].testUnavailable).length - 1, 5);
    assert.doesNotMatch(direct.html, /<form|Google/);
    direct.unmount();
    const available = mount(login, () => signup({ email: "learner@example.test", token: "fixture" }));
    assert.match(available.html, /autoComplete="current-password"/i);
    assert.match(available.html, /name="nickname"/);
    assert.doesNotMatch(available.html, /Google|forgot-password|href="[^"]*\/signup/);
    available.unmount();
  }
  assert.deepEqual(requests, []);
  assert.deepEqual(events, []);
  assert.equal(window.location.hash, "");
  session.isTestEnvironment = false;
  const normal = mount(login, () => signup(), reset);
  assert.match(normal.html, /Google/);
  assert.match(normal.html, /forgot-password/);
  assert.match(normal.html, /href="[^"]*\/signup/);
  assert.equal(normal.html.match(/<form/g)?.length, 3);
  normal.unmount();
});

test("demo accounts show the editable KST deadline and keep learning links without billing or password actions", async () => {
  const { demoContent } = require("../src/lib/demo-content.ts");
  window.location.hash = "";
  session.user = { id: 1, isDemo: true, plusEndsAt: "2030-12-31T16:20:00Z" };
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    path = prefix + "/settings";
    const settings = await SettingsPage();
    const menu = mount(SiteHeader, () => settings);
    assert.match(menu.html, />Demo<\/span>/);
    assert.ok(menu.html.includes(demoContent[language].expires));
    const expiry = menu.html.match(/<time [^>]*>(.*?) KST<\/time>/)[1];
    assert.match(expiry, /2031/);
    assert.match(expiry, /01[:.]20/);
    assert.ok(menu.html.includes(`href="${prefix}/settings/exam-history"`));
    assert.ok(menu.html.includes(`href="${prefix}/settings/contact"`));
    assert.doesNotMatch(menu.html, /href="[^"]*\/(plans|password|refunds|subscription)"/);
    menu.unmount();

    const direct = mount(PlansAccount, RefundSettings, SubscriptionSettings, PasswordConfirmForm,
      () => React.createElement(PasswordRequestForm, { purpose: "change" }),
      () => React.createElement(PasswordRequestForm, { purpose: "reset" }));
    assert.equal(direct.html.split(demoContent[language].billing).length - 1, 3);
    assert.equal(direct.html.split(demoContent[language].password).length - 1, 3);
    assert.doesNotMatch(direct.html, /<form|data-plans-checkout|plan-card-notice/);
    direct.unmount();
  }
  assert.deepEqual(requests, []);
});

test("demo and test wallets keep the balance and ledger without loading payments or a returned checkout", async () => {
  for (const isTestEnvironment of [false, true]) {
    session.isTestEnvironment = isTestEnvironment;
    session.user = { id: 1, isDemo: !isTestEnvironment };
    for (const query of [{}, { history: "payments" }, { purchase: crypto.randomUUID() }]) {
      search = new URLSearchParams(query);
      const wallet = mount(CreditsAccount);
      assert.doesNotMatch(wallet.html, /credits-topup|credit-card-notice/);
      await setImmediate();
      assert.deepEqual(requests.splice(0).map(request => request.url), ["/api/credits/", "/api/credits/transactions/?page=1"]);
      wallet.unmount();
    }
  }
});

test("test billing routes never start checkout, subscription, refund or order lookups for members or guests", async () => {
  const { authContent } = require("../src/lib/auth/auth-content.ts");
  const events = [];
  window.gtag = (...args) => events.push(args);
  session.isTestEnvironment = true;
  search = new URLSearchParams({ purchase: crypto.randomUUID() });
  for (const status of ["authenticated", "anonymous"]) {
    session.status = status;
    session.user = status === "authenticated" ? { id: 1 } : null;
    for (const [language] of languagePaths) {
      session.language = language;
      const direct = mount(PlansAccount, RefundSettings, SubscriptionSettings);
      assert.equal(direct.html.split(authContent[language].testUnavailable).length - 1, 3);
      assert.doesNotMatch(direct.html, /data-plans-checkout|plan-card-notice|login\?next|<button/);
      direct.unmount();
    }
  }
  await setImmediate();
  assert.deepEqual(requests, []);
  assert.deepEqual(events, []);
});

test("guests can browse all plans and each Plus card returns them to plans after login", () => {
  session.user = null;
  session.status = "anonymous";
  const { plansContent } = require("../src/lib/plans-content.ts");
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const page = mount(PlansAccount);
    const [free, ...offers] = page.html.match(/<article\b[\s\S]*?<\/article>/g) ?? [];
    assert.ok(free?.includes("<h2>Free</h2>"));
    assert.doesNotMatch(free, /<a\b|<button/);
    assert.equal(offers.length, 3);
    const amounts = [9900, 23900, 43900];
    for (const [index, card] of offers.entries()) {
      const price = new Intl.NumberFormat(language, { style: "currency", currency: "KRW" }).format(amounts[index]);
      assert.ok(card.includes(price));
      assert.equal((card.match(/<li>/g) ?? []).length, 3);
      const label = index === 0 ? plansContent[language].trial.start : plansContent[language].trial.pay;
      assert.ok(card.includes(`href="${prefix}/login?next=${encodeURIComponent(prefix + "/plans")}">${label}</a>`));
    }
    assert.doesNotMatch(page.html, /aria-current="true"/);
    assert.doesNotMatch(page.html, /plans-close/);
    assert.equal((page.html.match(/data-plans-checkout=/g) ?? []).length, offers.length);
    assert.ok(page.html.includes(plansContent[language].exit.title));
    page.unmount();
  }
  assert.deepEqual(requests, []);
});

test("going back from the public plans page waits for confirmation", () => {
  session.user = null;
  session.status = "anonymous";
  let opened = 0;
  plansDialog = { showModal() { opened++; }, focus() {} };
  const page = mount(PlansAccount);
  assert.equal(window.history.state.topiqPlansExit, true);

  window.history.state = null;
  window.dispatchEvent(new Event("popstate"));
  assert.equal(opened, 1);
  assert.equal(window.history.state.topiqPlansExit, true);
  assert.equal(window.dispatchEvent(new Event("beforeunload", { cancelable: true })), false);
  page.unmount();
  assert.equal(window.dispatchEvent(new Event("beforeunload", { cancelable: true })), true);
});

test("Plus links subscribers to their separate settings page below the offers", () => {
  const page = mount(() => React.createElement(CreditPurchase, { userId: 1, returnId: null, planAccount: {
      plans: [1, 3, 6].map(months => ({ months, currency: "krw", amount: 9900, bonusCredits: 400 })),
      active: true, currentPlanMonths: 3, endsAt: "2026-12-15T12:00:00Z", subscription: { months: 3, state: "ending" },
    }, onFulfilled() {} }));
  assert.doesNotMatch(page.html, /구독하기/);
  const cards = page.html.match(/<article\b[\s\S]*?<\/article>/g);
  assert.equal(cards.filter(card => card.includes("내 플랜")).length, 1);
  assert.match(cards[2], /aria-current="true"[\s\S]*?Plus 3개월[\s\S]*?내 플랜/);
  assert.doesNotMatch(page.html, /내 구독|<time|다음 결제 예정|만료 일시/);
  assert.ok(page.html.slice(page.html.lastIndexOf("</article>")).includes('href="/settings/subscription">구독 관리'));
  page.unmount();
});

test("monthly rejoining starts a paid checkout while eligible accounts require a trial offer", async t => {
  const clicks = capturePaymentButtons(t);
  const { publicPlans } = require("../src/lib/plans-content.ts");
  const posts = [];
  window.location.assign = () => {};
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    posts.push([url, JSON.parse(options.body)]);
    return Response.json({ id: "order", status: "pending", checkoutUrl: "https://checkout.stripe.com/example" });
  };
  for (const [trialEligible, trialDays] of [[false, 0], [true, undefined]]) {
    const plans = publicPlans.map(offer => ({ ...offer, priceId: "price-" + offer.months, trialDays: offer.months === 1 ? trialDays : 0 }));
    let button;
    const page = mount(() => {
      const ui = CreditPurchase({ userId: 1, planAccount: { plans, active: false, trialEligible } });
      const [offers] = React.Children.toArray(ui.props.children);
      button = offers.props.renderAction(plans[0]);
      return ui;
    });
    const [, monthly, quarterly, semiannual] = page.html.match(/<article\b[\s\S]*?<\/article>/g);
    assert.equal(button.props.disabled, trialEligible);
    if (!trialEligible) {
      assert.match(monthly, /₩9,900/);
      assert.match(monthly, /button-primary[^>]+>결제하고 시작/);
      assert.doesNotMatch(monthly, /7일 동안 0원/);
      button.props.onClick();
      clicks["계속하기"]();
      await setImmediate();
    }
    for (const term of [quarterly, semiannual]) assert.doesNotMatch(term, /<button[^>]*disabled/);
    page.unmount();
  }
  assert.equal(posts.length, 1);
  assert.equal(posts[0][0], "/api/plans/purchases/");
  assert.deepEqual(posts[0][1], { attemptId: posts[0][1].attemptId, priceId: "price-1", months: 1, offer: "monthly_paid" });
});

test("trial confirmation shows the quoted terms and can be submitted without a checkbox in every language", () => {
  const { plansContent, billingTime, planAmount } = require("../src/lib/plans-content.ts");
  const quote = { endsAt: "2099-09-20T01:45:16Z", consentVersion: "v1", priceId: "price-monthly", amount: 9900, currency: "krw" };
  for (const [language] of languagePaths) {
    session.language = language;
    const TrialConsent = imports["./TrialConsent"].default;
    const page = mount(() => React.createElement(TrialConsent, { quote, busy: false, onConfirm() {} }));
    assert.ok(page.html.includes(billingTime(language, quote.endsAt)));
    assert.ok(page.html.includes(planAmount(language, quote.amount)));
    assert.ok(page.html.includes(plansContent[language].trial.card));
    assert.doesNotMatch(page.html, /type="checkbox"/);
    assert.doesNotMatch(page.html, /type="submit"[^>]*disabled/);
    page.unmount();
    const pending = mount(() => React.createElement(TrialConsent, { quote, busy: true, onConfirm() {} }));
    assert.match(pending.html, /type="submit"[^>]*disabled/);
    pending.unmount();
  }
});

test("trial subscribers see their first charge or scheduled cancellation until the same access deadline", () => {
  const trialEndsAt = "2099-09-20T01:45:16Z";
  for (const state of ["trialing", "ending"]) {
    const account = { active: true, endsAt: trialEndsAt, trialEndsAt, firstChargeAmount: 9900, currentPlanMonths: 1,
      subscription: { state, months: 1 }, canOpenBillingPortal: true };
    const page = mount(() => React.createElement(SubscriptionSummary, { account }));
    assert.ok(page.html.includes(trialEndsAt));
    assert.equal(page.html.includes("첫 유료 전환 예정 일시"), state === "trialing");
    assert.equal(page.html.includes("9,900"), state === "trialing");
    assert.equal(page.html.includes("자동 결제 없음"), state === "ending");
    assert.ok(page.html.includes("결제 관리"));
    page.unmount();
  }
});

test("subscription details distinguish renewal, cancellation, overdue payment, prepaid and free access", () => {
  const paid = { active: true, currentPlanMonths: 3, endsAt: "2026-12-15T12:00:00Z" };
  const expired = { active: false, currentPlanMonths: null, endsAt: null };
  for (const [access, state, canOpenBillingPortal, showPlans, description] of [
    [paid, "active", true, false, "자동 갱신 중"], [paid, "ending", true, false, "자동 갱신 해지됨"],
    [paid, "past_due", true, false, "결제 수단을 확인"], [expired, "past_due", true, false, "결제 수단을 확인"],
    [paid, null, true, false, "자동 갱신 없음"], [paid, null, false, true, "자동 갱신 없음"],
    [expired, null, true, true, "이용 중인 유료 구독이 없습니다"], [expired, null, false, true, "이용 중인 유료 구독이 없습니다"],
  ]) {
    const account = { ...access, canOpenBillingPortal, subscription: state ? { months: 3, state } : null };
    const page = mount(() => React.createElement(SubscriptionSummary, { account }));
    assert.ok(page.html.includes(description));
    assert.equal(page.html.includes('dateTime="' + paid.endsAt + '"'), access.active);
    assert.ok(page.html.includes(access.active || state ? "Plus 3개월" : "Free"));
    assert.equal(/<button[^>]*>결제 관리<\/button>/.test(page.html), canOpenBillingPortal);
    assert.equal(page.html.includes("3개월마다"), Boolean(state));
    assert.equal(page.html.includes('href="/plans">요금제 보기</a>'), showPlans);
    if (state && !access.active) assert.ok(page.html.includes("현재 적용된 유료 이용 기간이 없습니다"));
    page.unmount();
  }
});

test("subscription settings fetch only the signed-in member's summary and preserve the guest login return", () => {
  const member = mount(SubscriptionSettings);
  assert.deepEqual(requests, [{ url: "/api/subscriptions/me/", method: "GET" }]);
  member.unmount();
  requests.length = 0;
  session.user = null;
  session.status = "anonymous";
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const page = mount(SubscriptionSettings);
    assert.ok(page.html.includes(`href="${prefix}/login?next=${encodeURIComponent(prefix + "/settings/subscription")}"`));
    page.unmount();
  }
  assert.deepEqual(requests, []);
});

test("monthly Plus members see both longer cycles even when they cannot schedule a change", () => {
  const { publicPlans } = require("../src/lib/plans-content.ts");
  const plans = publicPlans.map(offer => ({ ...offer, priceId: `price_${offer.months}` }));
  const nextBillingAt = "2099-12-10T08:00:00Z";
  const monthly = { plans, active: true, currentPlanMonths: 1, endsAt: nextBillingAt, nextBillingAt,
    subscription: { months: 1, state: "active" }, canChangePlan: true, scheduledChange: null };
  const scheduledChange = { id: "schedule", months: 3, amount: 23900, effectiveAt: nextBillingAt };
  for (const { changes, disabled, notice } of [
    { changes: {}, disabled: [] },
    { changes: { subscription: null, nextBillingAt: null, canChangePlan: false }, disabled: [3, 6], notice: /자동 갱신|이용권이 만료/ },
    { changes: { scheduledChange, canChangePlan: false }, disabled: [3, 6], notice: /<button[^>]*>3개월 변경 예약 취소<\/button>/ },
    { changes: { plans: plans.map(offer => offer.months === 3 ? { ...offer, priceId: null } : offer) }, disabled: [3] },
  ]) {
    const page = mount(() => React.createElement(CreditPurchase, { userId: 1, returnId: null,
      planAccount: { ...monthly, ...changes }, onFulfilled() {}, onPlanRefresh() {} }));
    const cards = page.html.match(/<article\b[\s\S]*?<\/article>/g);
    assert.doesNotMatch(page.html, /1개월로 변경|구독하기/);
    for (const months of [3, 6]) {
      const card = cards.find(card => card.includes(`<h2>Plus ${months}개월</h2>`));
      const button = card?.match(new RegExp(`<button([^>]*)>${months}개월로 변경</button>`));
      assert.ok(button, `Plus ${months}개월 card is missing its change button`);
      assert.equal(/\bdisabled\b/.test(button[1]), disabled.includes(months));
      if (disabled.includes(months)) {
        const reasonId = button[1].match(/aria-describedby="([^"]+)"/)?.[1];
        assert.ok(reasonId && card.includes(`id="${reasonId}"`), "disabled button must identify its explanation within this card");
      }
    }
    if (notice) assert.match(page.html, notice);
    page.unmount();
  }
  assert.deepEqual(requests, []);
});

test("a longer cycle must be confirmed with the renewal date, price and zero due today before scheduling once", async t => {
  const nextBillingAt = "2099-12-10T08:00:00Z";
  const account = { active: true, currentPlanMonths: 3, subscription: { state: "active", months: 3 },
    plans: [1, 3, 6].map(months => ({ months, priceId: `price_${months}`, amount: 43900, currency: "krw", bonusCredits: 400 })),
    nextBillingAt, canChangePlan: true, scheduledChange: null };
  const scheduledChange = { id: "sub_sched_six", months: 6, amount: 43900, effectiveAt: nextBillingAt };
  const updated = [];
  const calls = [];
  const clicks = capturePaymentButtons(t);
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    assert.equal(options.headers["X-CSRFToken"], "synthetic");
    calls.push([url, options.method, JSON.parse(options.body)]);
    return Response.json({ scheduledChange });
  };
  const page = mount(() => React.createElement(CreditPurchase, {
    planAccount: account, onPlanRefresh: value => updated.push(value), userId: 1, returnId: null, onFulfilled() {},
  }));
  assert.doesNotMatch(page.html, /1개월로 변경|3개월로 변경|구독하기/);
  assert.match(page.html, /<dialog[^>]*aria-labelledby=/);
  assert.match(page.html, /오늘 결제할 금액<\/dt><dd>₩0/);
  assert.match(page.html, /다음 결제 금액<\/dt><dd>₩43,900 · 6개월마다/);
  assert.match(page.html, /결제 주의사항/);
  assert.ok(page.html.includes(`dateTime="${nextBillingAt}"`));
  clicks["6개월로 변경"]();
  clicks["돌아가기"]();
  assert.deepEqual(calls, []);
  clicks["6개월로 변경"]();
  clicks["변경 예약"]();
  clicks["변경 예약"]();
  await setImmediate();
  assert.deepEqual(calls, [["/api/subscriptions/me/plan-change/", "POST", { months: 6, priceId: "price_6", effectiveAt: nextBillingAt }]]);
  assert.deepEqual(updated, [scheduledChange]);
  page.unmount();
});

test("settings display a scheduled change and cancel only that reservation before its effective time", async t => {
  const future = "2099-12-10T08:00:00Z";
  const account = { active: true, currentPlanMonths: 1, subscription: { state: "active", months: 1 }, endsAt: future,
    canChangePlan: false, canOpenBillingPortal: true, scheduledChange: { id: "sub_sched_three", months: 3, amount: 23900, effectiveAt: future } };
  let click;
  const runtime = require("react/jsx-runtime");
  const jsx = runtime.jsx;
  t.mock.method(runtime, "jsx", (type, props, key) => {
    if (type === "button" && props.children === "3개월 변경 예약 취소") click = props.onClick;
    return jsx(type, props, key);
  });
  const calls = [], updated = [];
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    assert.equal(options.headers["X-CSRFToken"], "synthetic");
    calls.push([url, options.method, JSON.parse(options.body)]);
    return Response.json({ scheduledChange: null });
  };
  const summary = () => React.createElement(SubscriptionSummary, { account, onRefresh: value => updated.push(value) });
  const page = mount(summary);
  assert.ok(page.html.includes("Plus 1개월") && page.html.includes("Plus 3개월") && page.html.includes("₩23,900"));
  click();
  click();
  await setImmediate();
  assert.deepEqual(calls, [["/api/subscriptions/me/plan-change/", "DELETE", { id: "sub_sched_three", months: 3, effectiveAt: future }]]);
  assert.deepEqual(updated, [null]);
  page.unmount();
  account.scheduledChange.effectiveAt = "2000-12-10T08:00:00Z";
  const expired = mount(summary);
  assert.doesNotMatch(expired.html, /3개월 변경 예약 취소/);
  expired.unmount();
});

test("a change confirmation held open until renewal refreshes the quote without submitting", () => {
  const nextBillingAt = new Date(Date.now() + 60_000).toISOString();
  const account = { active: true, currentPlanMonths: 1, subscription: { state: "active", months: 1 },
    nextBillingAt, canChangePlan: true, scheduledChange: null,
    plans: [{ months: 3, amount: 23900, priceId: "price_3", bonusCredits: 400, currency: "krw" }] };
  let confirm, reloads = 0;
  const { default: PlanChangeControls } = imports["./PlanChangeControls"];
  const tree = mount(() => {
    const controls = PlanChangeControls({ account, onRefresh: () => reloads++ });
    const offers = React.Children.toArray(controls.props.children)[0];
    confirm = offers.props.renderAction(account.plans[0]).props.onConfirm;
    return controls;
  });
  const originalNow = Date.now;
  try {
    Date.now = () => Date.parse(nextBillingAt);
    confirm();
    assert.equal(reloads, 1);
    assert.deepEqual(requests, []);
  } finally {
    Date.now = originalNow;
    tree.unmount();
  }
});

test("the billing button opens a single portal session returning to the localized subscription page", async t => {
  const posts = [], visits = [];
  const portalUrl = "https://billing.stripe.com/p/session/fixture";
  window.location = { assign: url => visits.push(url) };
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    posts.push([url, JSON.parse(options.body)]);
    return Response.json({ portalUrl });
  };
  const runtime = require("react/jsx-runtime");
  const jsx = runtime.jsx;
  let click;
  t.mock.method(runtime, "jsx", (type, props, key) => {
    if (type === "button") click = props.onClick;
    return jsx(type, props, key);
  });
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const account = { active: false, currentPlanMonths: null, endsAt: null, subscription: null, canOpenBillingPortal: true };
    const page = mount(() => React.createElement(SubscriptionSummary, { account }));
    await Promise.all([click(), click()]);
    assert.deepEqual(posts.splice(0), [["/api/credits/billing-portal/", { from: (prefix + "/settings/subscription").slice(1) }]]);
    assert.deepEqual(visits.splice(0), [portalUrl]);
    page.unmount();
  }
});

function mountPurchaseButton() {
  let click;
  function Purchase() {
    const tree = CreditPurchase({ userId: 1, returnId: null, cancelled: false, onFulfilled: () => {} });
    const controls = React.Children.toArray(tree.props.children).flatMap(control =>
      control.type === React.Fragment ? React.Children.toArray(control.props.children) : [control]);
    click = controls.find(control => control.type === "button" && control.props.className?.includes("credits-topup-button"))?.props.onClick;
    return tree;
  }
  const tree = mount(Purchase);
  return { ...tree, click };
}

test("payment history remains available by URL without a wallet button", async () => {
  const wallet = mount(CreditsAccount);
  assert.doesNotMatch(wallet.html, /href="\/credits\?history=payments"/);
  assert.match(wallet.html, /class="credits-available"[\s\S]*class="credits-topup"/);
  wallet.unmount();
  requests.length = 0;
  search = new URLSearchParams({ history: "payments" });
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const history = mount(CreditsAccount);
    await setImmediate();
    assert.deepEqual(requests.splice(0), [{ url: "/api/credits/purchases/?page=1", method: "GET" }]);
    assert.ok(history.html.includes(`href="${prefix}/credits"`));
    history.unmount();
  }
});

test("the settings list links to localized exam history, subscription management and refunds without fetching data", async () => {
  const { paymentHistoryContent } = require("../src/lib/credits-content.ts");
  const { pbtContent } = require("../src/lib/exam/pbt-content.ts");
  const { plansContent } = require("../src/lib/plans-content.ts");
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const page = await SettingsPage();
    const tree = mount(() => page);
    const { refundTitle, policy } = paymentHistoryContent[language];
    assert.ok(tree.html.includes('<a href="' + prefix + '/settings/exam-history">' + pbtContent[language].history));
    assert.ok(tree.html.includes('<a href="' + prefix + '/settings/subscription">' + plansContent[language].settingsTitle));
    assert.ok(tree.html.includes('<a href="' + prefix + '/settings/refunds">' + refundTitle));
    assert.ok(!tree.html.includes(policy));
    tree.unmount();
  }
  assert.deepEqual(requests, []);
});

test("exam history waits for sign-in and preserves the localized return path", async () => {
  session.user = null;
  for (const status of ["loading", "error", "anonymous"]) {
    session.status = status;
    for (const [language, prefix] of languagePaths) {
      session.language = language;
      const page = mount(ExamHistory);
      const loginHref = prefix + "/login?next=" + encodeURIComponent(prefix + "/settings/exam-history");
      assert.equal(page.html.includes(loginHref), status === "anonymous");
      page.unmount();
    }
  }
  assert.deepEqual(requests, []);
  session.user = { id: 1 };
  session.status = "authenticated";
  globalThis.fetch = async url => {
    requests.push(url);
    return Response.json({ attempts: [], pageCount: 1 });
  };
  const page = mount(ExamHistory);
  await setImmediate();
  assert.deepEqual(requests, ["/api/pbt/attempts/?format=all&page=1"]);
  page.unmount();
});

test("guests can start a reading check from home and PBT in every language, excluding IBT and demo sessions", () => {
  imports["../pbt/ReadingLevel"] = imports["./ReadingLevel"];
  for (const name of ["./HomeCards", "./InteractiveDots", "./LandingCharacter", "./ProductFilm"]) imports[name] = { default: () => null };
  imports["../../../public/brand/niied-logo.png"] = imports["./LandingPage.module.css"] = { default: {} };
  const { default: LandingPage } = load("components/landing/LandingPage.tsx");
  for (const [language] of languagePaths) {
    session.language = language;
    session.user = null;
    session.status = "anonymous";
    const t = require("../src/lib/exam/reading-level.ts").readingLevelCopy[language];
    const home = () => renderToStaticMarkup(React.createElement(LandingPage));
    const catalog = examFormat => renderToStaticMarkup(React.createElement(PbtCatalog, { examFormat }));
    for (const html of [home(), catalog("pbt")]) {
      assert.ok(html.includes(t.start) && html.includes(t.guestIntro));
      assert.doesNotMatch(html, /reading-level-meter|login\?next=/);
    }
    assert.doesNotMatch(catalog("ibt"), /id="reading-level"/);
    session.status = "authenticated";
    session.user = { id: 1, isDemo: true };
    assert.doesNotMatch(catalog("pbt"), /id="reading-level"/);
    assert.doesNotMatch(home(), /id="reading-test-title"/);
  }
});

function readingCheck(t, home = false) {
  const { default: ReadingLevel } = imports["./ReadingLevel"];
  const state = [], visits = [];
  let cursor;
  t.mock.method(imports["@/lib/use-navigation-router"], "default", () => ({ push: path => visits.push(path) }));
  t.mock.method(imports.react, "useRef", initial => state[cursor++] ??= { current: initial });
  t.mock.method(imports.react, "useState", initial => {
    const i = cursor++;
    if (!(i in state)) state[i] = initial;
    return [state[i], value => { state[i] = value; }];
  });
  const modal = { open: false, showModal() { this.open = true; }, close() { this.open = false; this.onClose(); } };
  function render(section = "reading") {
    cursor = 0;
    const tree = ReadingLevel({ home, section });
    const [summary, controls, dialog] = home ? [tree.props.children[1], tree.props.children[0], tree.props.children[2]] : tree.props.children.slice(1);
    dialog.props.ref.current = modal;
    modal.onClose = dialog.props.onClose;
    const [load, focus] = effects.splice(0);
    focus();
    return {
      load, summary, action: home ? controls : controls.props.children[0], controls,
      heading: dialog.props.children[0], body: dialog.props.children[2],
    };
  }
  async function confirm() {
    const [, , question, actions] = render().body.props.children;
    assert.ok(actions.props.children[1].props.disabled);
    question.props.onAnswer(question.props.question.position, { selectedOption: 3 });
    const submit = render().body.props.children[3].props.children[1];
    assert.equal(submit.props.disabled, false);
    submit.props.onClick(); submit.props.onClick();
    await setImmediate();
  }
  return { render, modal, confirm, visits };
}

test("home checks cover reading and listening, stop audio when closed and require login before results", async t => {
  session.user = null;
  session.status = "anonymous";
  const events = [];
  window.location = new URL("https://topiq.test/?private#secret");
  window.gtag = (...args) => events.push(args);
  let count = 0;
  globalThis.fetch = async (path, options) => {
    if (path === "/api/csrf/") return Response.json({ csrfToken: "test" });
    const body = JSON.parse(options.body);
    requests.push([path, options.method, body]);
    if (path.endsWith("/answers/")) count++;
    const section = count < 2 ? "reading" : "listening";
    return Response.json(count === 4 ? { status: "login_required", answeredCount: count } :
      { status: "in_progress", section, answeredCount: count, question: {
        position: count % 2 + 1, version: "private" + count, audioUrl: count < 2 ? "" : "https://example.test/private.mp3",
      } });
  };
  const { render, modal, confirm } = readingCheck(t, true);
  render().load();
  assert.deepEqual(requests, []);
  render().action.props.onClick();
  await setImmediate();
  assert.match(renderToStaticMarkup(render().heading), /1 \/ 2 · 읽기/);
  assert.ok(!render().body.props.children[1]);
  await confirm();
  await confirm();
  assert.match(renderToStaticMarkup(render().heading), /2 \/ 2 · 듣기/);
  const audio = render().body.props.children[1];
  assert.equal(audio.props.children.type, imports["./ListeningPlayer"].default);
  assert.equal(audio.props.children.props.url, "https://example.test/private.mp3");
  assert.equal(audio.props.children.props.mode, undefined);
  audio.props.onPlayingCapture(); audio.props.onPlayingCapture();
  modal.close();
  assert.ok(!render().body.props.children[1]);
  render().action.props.onClick();
  await setImmediate();
  await confirm();
  const nextAudio = render().body.props.children[1];
  assert.notEqual(nextAudio.props.children.key, audio.props.children.key);
  nextAudio.props.onPlayingCapture();
  await confirm();
  assert.ok(modal.open);
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    const html = renderToStaticMarkup(render().body);
    const next = encodeURIComponent(prefix + "/settings/ability?placement=1");
    assert.ok(html.includes(prefix + "/login?next=" + next));
    assert.ok(html.includes(prefix + "/signup?next=" + next));
    assert.doesNotMatch(html, /Lv\.|private|reading-level-meter/);
  }
  render().action.props.onClick();
  assert.equal(requests.length, 6);
  assert.deepEqual(requests[0], ["/api/level-test/start/", "POST", { mode: "combined" }]);
  assert.ok(requests.every(([, , body]) => body.mode === "combined"));
  assert.deepEqual(events.map(event => event[2].content_id), ["start", "listening_audio", "resume", "listening_audio", "login"]);
  assert.ok(events.every(event => event[1] === "select_content" && event[2].page_location === "https://topiq.test/"));
  assert.doesNotMatch(JSON.stringify(events), /private|secret|selectedOption|version/);
});

test("older guest links forward to My skills in the same language without carrying unrelated query parameters", t => {
  const visits = [];
  t.mock.method(imports["@/lib/use-navigation-router"], "default", () => ({ replace: path => visits.push(path) }));
  window.location = new URL("https://topiq.test/pbt?placement=1&extra=ignored#reading-level");
  for (const [language, prefix] of languagePaths) {
    session.language = language;
    renderToStaticMarkup(React.createElement(PbtCatalog));
    effects.splice(0)[0]();
    assert.equal(visits.pop(), prefix + "/settings/ability?placement=1");
  }
});

test("the PBT tabs share one TOPIK estimate and link to My skills without exam shortcuts", async t => {
  window.location = new URL("https://topiq.test/pbt?private#secret");
  const events = [];
  window.gtag = (...args) => events.push(args);
  globalThis.fetch = async path => {
    requests.push(path);
    return Response.json({
      reading: { status: "completed", level: 84, band: "challenge", recommendedExamId: "private" },
      listening: { status: "completed", level: 51, band: "standard", recommendedExamId: "private" },
      topik: { scoreSum: 112, minGrade: 3, maxGrade: 4 },
    });
  };
  const { render } = readingCheck(t);
  const cleanup = render().load();
  cleanup();
  render().load();
  await setImmediate();
  for (const [section, heading] of [["reading", /내 읽기 레벨.*Lv\. 84/], ["listening", /내 듣기 레벨.*Lv\. 51/]]) {
    const { summary, controls, action } = render(section);
    const html = renderToStaticMarkup(summary);
    assert.match(html, heading);
    assert.match(html, /TOPIK II PBT 예상 총점.*142–172 \/ 300.*예상 급수.*3급 – 4급/);
    assert.doesNotMatch(html, /추천 난이도|도전|표준|학습용 추정치|최근 20개/);
    assert.doesNotMatch(renderToStaticMarkup(controls), /모의고사 1회 보기/);
    assert.equal(action.props.href, "/settings/ability");
  }
  const listening = render("listening");
  assert.match(renderToStaticMarkup(listening.summary), /role="meter".*aria-valuemax="100" aria-valuenow="51"/);
  listening.action.props.onClick();
  for (const [language] of languagePaths) {
    session.language = language;
    const copy = imports["@/app/settings/ability/copy"].abilityCopy[language];
    const html = renderToStaticMarkup(render().summary);
    assert.ok(html.includes(copy.total) && html.includes(copy.estimate) && html.includes(copy.grade.replace("{n}", "4")));
  }
  assert.deepEqual(requests, ["/api/me/abilities/"]);
  assert.deepEqual(events, [["event", "select_content", {
    content_type: "level_test", content_id: "my_skills", page_location: "https://topiq.test/pbt", page_referrer: "",
    send_to: require("../src/lib/analytics.ts").GA_MEASUREMENT_ID,
  }]]);
});

test("a member with reading completed resumes listening after a conflict and goes to My skills", async t => {
  const check = { status: "in_progress", section: "listening", answeredCount: 2,
    question: { position: 1, version: "current", audioUrl: "https://example.test/current.mp3" } };
  let submits = 0;
  window.location = new URL("https://topiq.test/pbt?diagnose=1#reading-level");
  globalThis.fetch = async (path, options) => {
    if (path === "/api/csrf/") return Response.json({ csrfToken: "test" });
    requests.push([path, options.method, options.body && JSON.parse(options.body)]);
    if (path === "/api/me/abilities/") return Response.json({ reading: { status: "completed", level: 68 }, listening: { status: "not_started" }, topik: null });
    if (path === "/api/level-test/start/") return Response.json(check);
    return ++submits === 1 ? Response.json({ error: "stale" }, { status: 409 }) : Response.json({ status: "completed" });
  };
  const { render, modal, confirm, visits } = readingCheck(t);
  render().load();
  await setImmediate();
  assert.doesNotMatch(renderToStaticMarkup(render().summary), /예상 총점|예상 급수|NaN/);
  assert.match(renderToStaticMarkup(render().action), /진단 이어하기/);
  const open = render().action.props.onClick;
  open(); open();
  await setImmediate();
  assert.ok(modal.open);
  await confirm();
  const error = render().body;
  assert.equal(error.props.role, "alert");
  error.props.children[1].props.onClick();
  await setImmediate();
  await confirm();
  render();
  assert.equal(modal.open, false);
  assert.deepEqual(visits, ["/settings/ability"]);
  const resume = ["/api/level-test/start/", "POST", { mode: "combined" }];
  const answer = ["/api/level-test/answers/", "POST", { mode: "combined", version: "current", selectedOption: 3 }];
  assert.deepEqual(requests, [["/api/me/abilities/", "GET", undefined], resume, answer, resume, answer]);
});

test("PBT results show only confirmed level changes and distinguish new answers from the scoring window", t => {
  imports["./ListeningSession"] = { default: () => null };
  const { default: PbtAttempt } = load("components/pbt/PbtAttempt.tsx");
  let attempt;
  t.mock.method(imports.react, "useEffectEvent", callback => callback);
  t.mock.method(imports.react, "useState", initial => {
    const value = attempt ?? initial;
    attempt = null;
    return React.useState(value);
  });
  function result(change, section = "reading") {
    attempt = { status: "submitted", title: "PBT", section, items: [], [section + "AbilityChange"]: change };
    return renderToStaticMarkup(React.createElement(PbtAttempt, { review: true, id: "test" }));
  }
  assert.doesNotMatch(result(), /reading-level-change/);
  assert.match(result({ before: 60, after: 67, addedCount: 31 }), /Lv\. 60 → Lv\. 67 \(\+7\).*새로 기록한 문항 31 · 최근 최대 20문항 기준/);
  assert.match(result({ before: 60, after: 57, addedCount: 5 }, "listening"), /듣기 레벨.*Lv\. 60 → Lv\. 57 \(-3\)/);
  assert.match(result({ before: 60, after: 60, addedCount: 2 }), /Lv\. 60 → Lv\. 60<\/strong>/);
});

test("exam catalogs reuse access flags for pending history even after a development effect replay", async () => {
  window.location.hash = "";
  for (const examFormat of ["pbt", "ibt"]) {
    const catalog = Promise.withResolvers();
    globalThis.fetch = async url => {
      requests.push(url);
      return url.endsWith("/exams/") ? catalog.promise
        : Response.json({ attempts: [{ examFormat, status: "in_progress", examId: "sample" }], pageCount: 1 });
    };
    renderToStaticMarkup(React.createElement(PbtCatalog, { examFormat }));
    const setups = effects.splice(0);
    setups.map(setup => setup()).forEach(cleanup => cleanup?.());
    const cleanups = setups.map(setup => setup());
    await setImmediate();
    const expected = [`/api/${examFormat}/attempts/?page=1`, `/api/${examFormat}/exams/`];
    assert.deepEqual(requests.slice().sort(), expected);
    catalog.resolve(Response.json({ exams: [{ id: "sample", accessible: true }] }));
    await setImmediate();
    assert.deepEqual(requests.splice(0).sort(), expected);
    cleanups.forEach(cleanup => cleanup?.());
  }
});

test("embedded history waits for the catalog before offering a paid plan or resume link", t => {
  const attempts = [{ id: "pending", examId: "sample", examFormat: "ibt", status: "in_progress", mode: "practice",
    title: "Sample", section: "reading", startedAt: "2027-01-01T00:00:00Z" }];
  let loaded;
  t.mock.method(imports.react, "useState", initial => {
    if (initial !== null || !loaded) return React.useState(initial);
    const page = loaded;
    loaded = null;
    return React.useState(page);
  });
  function render(exams) {
    loaded = { attempts, accessibleIds: new Set(), pageCount: 1 };
    return renderToStaticMarkup(React.createElement(ExamHistory, { format: "ibt", exams }));
  }
  assert.doesNotMatch(render(null), /href=/);
  assert.match(render([{ id: "sample", accessible: false }]), /href="\/plans"/);
  assert.match(render([{ id: "sample", accessible: true }]), /href="\/ibt\/attempts\/pending"/);
});

test("standalone history still checks access to each format with an unfinished attempt", async () => {
  globalThis.fetch = async url => {
    requests.push(url);
    if (url.endsWith("/exams/")) return Response.json({ exams: [] });
    return Response.json({ attempts: ["ibt", "pbt", "ibt"].map(examFormat => ({ examFormat, status: "in_progress" })), pageCount: 2 });
  };
  const page = mount(ExamHistory);
  await setImmediate();
  assert.deepEqual(requests, ["/api/pbt/attempts/?format=all&page=1", "/api/pbt/exams/", "/api/ibt/exams/"]);
  page.unmount();
});

test("public refund details link back to settings and keep their language on sign-in", () => {
  session.user = null;
  session.status = "anonymous";
  for (const [language, prefix, title] of [
    ["ko", "", "일회성 크레딧 환불"], ["en", "/en", "One-time credit refunds"], ["id", "/id", "Pengembalian dana isi ulang satu kali"],
    ["zh", "/zh", "单次积分充值退款"], ["vi", "/vi", "Hoàn tiền cho lần nạp điểm lẻ"],
  ]) {
    session.language = language;
    const tree = mount(RefundSettings);
    assert.ok(tree.html.includes(title));
    assert.ok(tree.html.includes('href="' + prefix + '/settings"'));
    assert.ok(tree.html.includes(`href="${prefix}/terms"`));
    assert.ok(tree.html.includes(`href="${prefix}/login?next=${encodeURIComponent(prefix + "/settings/refunds")}"`));
    tree.unmount();
  }
  for (const status of ["loading", "error"]) {
    session.status = status;
    const tree = mount(RefundSettings);
    assert.match(tree.html, /<h1[^>]*>/);
    assert.doesNotMatch(tree.html, /login\?next/);
    tree.unmount();
  }
  assert.deepEqual(requests, []);
});

test("signed-in refund details load the shared one-time order list under the refund policy", () => {
  const tree = mount(RefundSettings);
  assert.match(tree.html, /<h1[^>]*>일회성 크레딧 환불<\/h1>[\s\S]*<h2[^>]*>내 충전 주문<\/h2>/);
  assert.doesNotMatch(tree.html, /크레딧으로 돌아가기|login\?next/);
  assert.deepEqual(requests, [{ url: "/api/credits/purchases/?page=1", method: "GET" }]);
  tree.unmount();
});

test("unused orders offer a full refund and each contact button selects its own order", () => {
  const { PaymentRow } = imports["./PaymentHistory"];
  const order = { id: crypto.randomUUID(), paidAt: "2026-11-21T12:00:00Z", credits: 1000, remainingCredits: 1000 };
  function row(refundState, remainingCredits) {
    return renderToStaticMarkup(React.createElement(PaymentRow, {
      order: { ...order, refundState, remainingCredits }, amount: "₩4,900", disabled: false, onRefund() {}, onContact() {},
    }));
  }
  assert.match(row("eligible", 1000), /<button[^>]*>전액 환불<\/button>/);
  const used = row("contact", 900);
  assert.match(used, /잔여 900 \/ 1,000 크레딧/);
  assert.match(used, /<button[^>]*aria-haspopup="dialog"[^>]*>고객 문의<\/button>/);
  assert.doesNotMatch(used, /mailto:/);
  const selected = [];
  const orderIds = [order.id, crypto.randomUUID()];
  for (const id of orderIds) {
    const rendered = PaymentRow({ order: { ...order, id, refundState: "contact" }, disabled: false, amount: "₩4,900",
      onRefund: () => assert.fail("contact must not issue a refund"), onContact: orderId => selected.push(orderId) });
    React.Children.toArray(rendered.props.children).find(child => child.type === "button").props.onClick();
  }
  assert.deepEqual(selected, orderIds);
  assert.doesNotMatch(row("held", 1000), /<button/);
  assert.match(row("processing", 1000), /환불 처리 중/);
  assert.doesNotMatch(row("refunded", 0), /<button/);
});

test("refund settings link each order to its localized refund card", async () => {
  const { PaymentRow } = imports["./PaymentHistory"];
  const { contactContent } = require("../src/lib/contact-content.ts");
  for (const [language, prefix, label] of [
    ["ko", "", "주문번호"], ["en", "/en", "Order number"], ["id", "/id", "Nomor pesanan"],
    ["zh", "/zh", "订单号"], ["vi", "/vi", "Mã đơn hàng"],
  ]) {
    session.language = language;
    const order = { id: crypto.randomUUID(), paidAt: "2026-11-21T12:00:00Z", credits: 1000, remainingCredits: 900, refundState: "contact" };
    const row = mount(() => React.createElement(PaymentRow, { order, amount: "₩4,900", disabled: false, onRefund() {} }));
    const link = new URL(row.html.match(/<a href="([^"]+)"/)[1], "https://example.test");
    assert.equal(link.pathname, `${prefix}/settings/contact`);
    assert.equal(link.searchParams.get("order"), order.id);
    const page = await ContactPage({ searchParams: Promise.resolve(Object.fromEntries(link.searchParams)) });
    const html = renderToStaticMarkup(page);
    const [general, refund] = html.match(/<section\b[\s\S]*?<\/section>/g);
    const guidance = contactContent[language].refund;
    for (const text of [guidance.description, guidance.emailGuidance, guidance.orderIncluded, `${label}: ${order.id}`]) {
      assert.ok(refund.includes(text));
      assert.ok(!general.includes(text));
    }
    assert.ok(!refund.includes(guidance.includeOrder));
    assert.equal(link.hash, "#refund-inquiry");
    assert.ok(refund.includes(`id="${link.hash.slice(1)}"`) && refund.includes(order.id));
    assert.doesNotMatch(refund, /mailto:|href="[^\"]*\/settings\/refunds"/);
    assert.ok(!general.includes(order.id));
    row.unmount();
  }
  assert.deepEqual(requests, []);
});

test("contact visits without a single valid order show refund guidance and keep the ordinary refund email", async () => {
  const { contactContent } = require("../src/lib/contact-content.ts");
  for (const [language, { refund }] of Object.entries(contactContent)) {
    session.language = language;
    for (const order of [undefined, "invalid", [crypto.randomUUID(), crypto.randomUUID()]]) {
      const page = await ContactPage({ searchParams: Promise.resolve({ order }) });
      const html = renderToStaticMarkup(page);
      assert.ok(html.includes(refund.description) && html.includes(refund.emailGuidance));
      assert.ok(html.includes(refund.includeOrder) && !html.includes(refund.orderIncluded));
      assert.doesNotMatch(html, /body=/);
    }
  }
});

test("only confirming a new full refund submits it and checking an existing request needs no new confirmation", () => {
  const { PaymentRow } = imports["./PaymentHistory"];
  const order = { id: crypto.randomUUID(), paidAt: "2026-11-21T12:00:00Z", credits: 1000, remainingCredits: 1000 };
  let submissions = 0;
  function click(refundState) {
    const rendered = PaymentRow({ order: { ...order, refundState }, amount: "₩4,900", disabled: false,
      onRefund: () => submissions++, onContact: () => assert.fail("unexpected billing inquiry") });
    React.Children.toArray(rendered.props.children).find(child => child.type === "button").props.onClick();
  }
  let accepted = false;
  window.confirm = message => {
    assert.ok(message.includes("₩4,900") && message.includes("1,000"));
    return accepted;
  };
  click("eligible");
  assert.equal(submissions, 0);
  accepted = true;
  click("eligible");
  assert.equal(submissions, 1);
  window.confirm = () => assert.fail("existing refund should check status immediately");
  click("confirming");
  assert.equal(submissions, 2);
});

test("the billing dialog shows selectable order details and email instructions in each supported language", () => {
  const { default: BillingContactDialog } = imports["./BillingContactDialog"];
  for (const [language, copy] of [["ko", "복사"], ["en", "Copy"], ["id", "Salin"], ["zh", "复制"], ["vi", "Sao chép"]]) {
    session.language = language;
    const id = crypto.randomUUID();
    const tree = mount(() => React.createElement(BillingContactDialog, { orderId: id, onDismiss() {} }));
    assert.match(tree.html, /<dialog[^>]*aria-labelledby=/);
    assert.ok(tree.html.includes("billing@unigate.kr") && tree.html.includes(id));
    assert.equal(tree.html.split(` · ${copy}"`).length - 1, 2);
    assert.match(tree.html, /Gmail/);
    assert.doesNotMatch(tree.html, /mailto:/);
    tree.unmount();
  }
});

test("a top-up saves the language before leaving for Stripe's shared return URL", async t => {
  const clicks = capturePaymentButtons(t);
  const steps = [];
  session.setLanguage = code => steps.push(code);
  window.location.assign = url => steps.push(url);
  savedCheckout(t, crypto.randomUUID());
  const checkoutUrl = "https://checkout.stripe.com/example";
  globalThis.fetch = async url => Response.json(url === "/api/csrf/" ? { csrfToken: "synthetic" } :
    { id: "order", status: "pending", checkoutUrl });
  for (const [language, label] of [["zh", "继续"], ["vi", "Tiếp tục"]]) {
    session.language = language;
    const page = mountPurchaseButton();
    page.click();
    clicks[label]();
    await setImmediate();
    assert.deepEqual(steps.splice(0), [language, checkoutUrl]);
    page.unmount();
  }
});

test("top-up badge preserves the checkout attempt and Price ID across double clicks and retries", async t => {
  const clicks = capturePaymentButtons(t);
  const attemptId = "10c9b4ea-f68f-44c2-bb79-4bf13d951ab2";
  savedCheckout(t, attemptId);
  const attempts = [], redirects = [], events = [];
  window.location = { assign: url => redirects.push(url) };
  window.setTimeout = setTimeout;
  window.clearTimeout = clearTimeout;
  window.gtag = (command, name, params, callback) => {
    if (command === "get") callback(undefined);
    else events.push([name, params]);
  };
  let loseResponse;
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    attempts.push(JSON.parse(options.body));
    if (attempts.length === 1) return new Promise((_, reject) => { loseResponse = reject; });
    return Response.json({ id: "order", status: "pending", checkoutUrl: "https://checkout.stripe.com/example" });
  };
  const first = mountPurchaseButton();
  assert.match(first.html, /<button[^>]*class="credits-topup-button"[^>]*>충전<\/button>/);
  assert.doesNotMatch(first.html, /₩6,700|Stripe 영수증|credit-topup-price/);
  assert.doesNotMatch(first.html, /id="credit-card-notice"/);
  first.click();
  first.click();
  clicks["돌아가기"]();
  await setImmediate();
  assert.equal(attempts.length, 0);
  first.click();
  clicks["계속하기"]();
  clicks["계속하기"]();
  await setImmediate();
  assert.equal(attempts.length, 1);
  loseResponse(new TypeError("network error"));
  await setImmediate();
  first.unmount();
  const retry = mountPurchaseButton();
  retry.click();
  clicks["계속하기"]();
  await setImmediate();
  retry.unmount();
  const resumed = mountPurchaseButton();
  resumed.click();
  clicks["계속하기"]();
  await setImmediate();
  assert.deepEqual(attempts, Array(3).fill({ attemptId, priceId: price.priceId }));
  assert.deepEqual(redirects, Array(2).fill("https://checkout.stripe.com/example"));
  assert.deepEqual(events.map(([name]) => name), ["payment_notice_view", "payment_notice_dismiss",
    "payment_notice_view", "payment_notice_continue", "payment_notice_view", "payment_notice_continue", "begin_checkout",
    "payment_notice_view", "payment_notice_continue"]);
  assert.ok(events.every(([, params]) => params.send_to === "G-MNFFKP03XD"));
  resumed.unmount();
});

test("a quote conflict clears the saved attempt without submitting a replacement order", async t => {
  const clicks = capturePaymentButtons(t);
  const storage = savedCheckout(t, crypto.randomUUID());
  let posts = 0;
  globalThis.fetch = async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
    if (url === "/api/credits/price/") return Response.json({ ...price, priceId: "price_updated", amount: 7100 });
    assert.equal(JSON.parse(options.body).priceId, price.priceId);
    posts++;
    return Response.json({ error: "price_changed" }, { status: 409 });
  };
  const first = mountPurchaseButton();
  first.click();
  clicks["계속하기"]();
  await setImmediate();
  assert.equal(storage.size, 0);
  first.unmount();
  const refreshed = mountPurchaseButton();
  assert.match(refreshed.html, /충전 가격을 불러오는 중/);
  assert.equal(posts, 1);
  refreshed.unmount();
});

test("the header makes no balance request; the wallet reads one balance followed by its ledger", async () => {
  path = "/pbt";
  const exam = mount(SiteHeader);
  window.dispatchEvent(new Event("focus"));
  assert.deepEqual(requests, []);
  exam.unmount();

  path = "/credits";
  const wallet = mount(SiteHeader, CreditsAccount);
  await setImmediate();
  assert.deepEqual(requests, [
    { url: "/api/credits/", method: "GET" },
    { url: "/api/credits/price/", method: "GET" },
    { url: "/api/credits/transactions/?page=1", method: "GET" },
  ]);
  wallet.unmount();
});

test("the visible writing badge refreshes on mount and focus, and aborts on leaving", () => {
  for (path of ["/writing", "/writing/sets/example"]) {
    const signals = [];
    session.refreshCredits = signal => { signals.push(signal); return writingApi.creditsRequest("", signal); };
    const badge = mount(SiteHeader, WritingCreditBadge);
    assert.match(badge.html, /<strong>73<\/strong>/);
    assert.equal(signals.length, 1);
    window.dispatchEvent(new Event("focus"));
    assert.equal(signals.length, 2);
    badge.unmount();
    assert.ok(signals.every(signal => signal.aborted));
    window.dispatchEvent(new Event("focus"));
    assert.equal(signals.length, 2);
  }
});

test("opening a writing set loads its configuration and questions once across answer form mounts", async () => {
  const id = "08c95956-07e6-458d-a2b4-442551a438f7";
  const config = { enabled: true, priceVersion: "current", timeoutSeconds: 45 };
  const usage = { used: 1, remaining: 19, pending: 0, limit: 20 };
  const slots = [51, 52, 53, 54];
  const detail = { questions: slots.map(number => ({ number })), evaluationUsage: Object.fromEntries(slots.map(slot => [slot, usage])) };
  globalThis.fetch = async (url, options) => {
    requests.push([options.method, url]);
    return Response.json(url.endsWith("evaluation-config/") ? config : detail);
  };
  const study = mount(() => React.createElement(WritingStudy, { id }));
  await setImmediate();
  for (const slot of slots) {
    const answer = mount(() => React.createElement(WritingAnswer, {
      setId: id, setNumber: 1, slot, draft: { a: "답", text: "답" }, config, usage,
      refreshUsage: signal => writingApi.writingRequest(`sets/${id}/`, signal),
      refreshConfig: signal => writingApi.writingRequest("evaluation-config/", signal),
    }));
    assert.match(answer.html, /type="submit"/);
    assert.doesNotMatch(answer.html, /type="submit"[^>]*disabled|아직 평가를 이용할 수 없습니다/);
    await setImmediate();
    answer.unmount();
  }
  assert.deepEqual(requests, [["GET", "/api/writing/evaluation-config/"], ["GET", `/api/writing/sets/${id}/`]]);
  study.unmount();
});

test("writing submissions update usage from the server and recheck just the rejected policy", async t => {
  let submit;
  const runtime = require("react/jsx-runtime");
  const jsxs = runtime.jsxs;
  t.mock.method(runtime, "jsxs", (type, props, key) => {
    if (type === "form") submit = props.onSubmit;
    return jsxs(type, props, key);
  });
  const usage = { used: 1, remaining: 19, pending: 0, limit: 20 };
  const newUsage = { ...usage, used: 2, remaining: 18 };
  for (const error of [null, "evaluation_limit_reached", "price_changed"]) {
    const calls = [], updates = [];
    globalThis.fetch = async (url, options) => {
      calls.push([options.method, url]);
      if (url === "/api/csrf/") return Response.json({ csrfToken: "synthetic" });
      const { id, typeSlot } = JSON.parse(options.body);
      return error ? Response.json({ error }, { status: 409 }) : Response.json({ id, typeSlot, status: "succeeded", usage: newUsage });
    };
    const form = mount(() => React.createElement(WritingAnswer, {
      setId: "example-set", setNumber: 1, slot: 51, draft: { a: "답" }, config: { enabled: true, priceVersion: "current", timeoutSeconds: 45 }, usage,
      onSubmitted: (slot, counts) => updates.push([slot, counts]),
      refreshUsage: async () => { updates.push("usage"); },
      refreshConfig: async () => { updates.push("config"); },
    }));
    submit({ preventDefault() {} });
    await setImmediate();
    form.unmount();
    assert.deepEqual(calls, [["GET", "/api/csrf/"], ["POST", "/api/writing/evaluations/"]]);
    assert.deepEqual(updates, error === null ? [[51, newUsage]] : [error === "price_changed" ? "config" : "usage"]);
  }
});

test("a failed writing result lookup refreshes usage and preserves its evaluation ID for recovery", async t => {
  const id = "saved-evaluation";
  const key = "topiq-writing:1:example-set:51";
  const storage = mockSessionStorage(t, key, id);
  const usage = { used: 2, remaining: 18, pending: 0, limit: 20 };
  const calls = [], updates = [];
  globalThis.fetch = async (url, options) => {
    calls.push([options.method, url]);
    return calls.length === 1 ? Response.json({}, { status: 503 })
      : Response.json({ id, typeSlot: 51, status: "succeeded", usage });
  };
  const render = () => React.createElement(WritingAnswer, {
    setId: "example-set", setNumber: 1, slot: 51, draft: {}, config: { enabled: true }, usage,
    onSubmitted: (slot, counts) => updates.push([slot, counts]),
    refreshUsage: async signal => { assert.equal(signal.aborted, false); updates.push("usage"); },
    refreshConfig: async () => { updates.push("config"); },
  });
  const first = mount(render);
  await setImmediate();
  first.unmount();
  const lookup = ["GET", `/api/writing/evaluations/${id}/`];
  assert.deepEqual(calls, [lookup]);
  assert.deepEqual(updates, ["usage"]);
  assert.equal(storage.get(key), id);
  const reopened = mount(render);
  await setImmediate();
  reopened.unmount();
  assert.deepEqual(calls, [lookup, lookup]);
  assert.deepEqual(updates, ["usage", [51, usage]]);
  assert.equal(storage.has(key), false);
});

test("hidden history badges and unauthenticated writing pages do not request a balance", () => {
  for (const [pathname, status] of [["/writing/history", "authenticated"], ["/writing/history/example", "authenticated"],
    ["/writing", "loading"], ["/writing", "anonymous"]]) {
    path = pathname;
    session.status = status;
    if (status === "anonymous") session.user = null;
    const badge = mount(WritingCreditBadge);
    assert.equal(badge.html, "");
    window.dispatchEvent(new Event("focus"));
    badge.unmount();
  }
  assert.deepEqual(requests, []);
});
