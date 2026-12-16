export const GA_MEASUREMENT_ID = "G-MNFFKP03XD";
export const GA_READY_EVENT = "topiq:analytics-ready";
const disabledKey = `ga-disable-${GA_MEASUREMENT_ID}` as const;

type EventParams = Record<string, string | number | Record<string, string | number>[]>;
type AnalyticsWindow = Window & {
  [disabledKey]?: boolean;
  gtag?: {
    (command: "event", name: string, params: EventParams): void;
    (command: "get", target: string, field: "client_id", callback: (value: unknown) => void): void;
  };
};

// The tag can already be running when a visitor signs in. Preserve any earlier opt-out.
let disabledBySession = false;
export function setSessionAnalyticsBlocked(blocked: boolean) {
  const browser = window as AnalyticsWindow;
  if (blocked && !browser[disabledKey]) {
    browser[disabledKey] = true;
    disabledBySession = true;
  } else if (!blocked && disabledBySession) {
    delete browser[disabledKey];
    disabledBySession = false;
  }
}

export function trackEvent(name: string, params: EventParams) {
  const browser = window as AnalyticsWindow;
  if (!browser[disabledKey]) browser.gtag?.("event", name, { ...params, send_to: GA_MEASUREMENT_ID });
}

export function observeExamStats(root: HTMLElement, examFormat: "pbt" | "ibt", section: "reading" | "listening", onTracked: () => void) {
  if ((window as AnalyticsWindow)[disabledKey]) return;
  const panels = root.querySelectorAll(".pbt-item-stats");
  if (!panels.length || typeof IntersectionObserver === "undefined") return;
  let active = true;
  const record = () => {
    if (!active) return;
    active = false;
    trackEvent("view_item_stats", {
      exam_format: examFormat, section,
      page_location: `${window.location.origin}/${examFormat}/attempts/result`, page_referrer: "",
    });
    onTracked();
  };
  const observer = new IntersectionObserver(entries => {
    if (!active || !entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    if ((window as AnalyticsWindow).gtag) record();
    else window.addEventListener(GA_READY_EVENT, record, { once: true });
  });
  panels.forEach(panel => observer.observe(panel));
  return () => {
    active = false;
    observer.disconnect();
    window.removeEventListener(GA_READY_EVENT, record);
  };
}

export function getAnalyticsClientId(): Promise<string | undefined> {
  const browser = window as AnalyticsWindow;
  const { gtag } = browser;
  if (!gtag || browser[disabledKey]) return Promise.resolve(undefined);
  return new Promise(resolve => {
    const timeout = window.setTimeout(() => resolve(undefined), 300);
    gtag("get", GA_MEASUREMENT_ID, "client_id", value => {
      window.clearTimeout(timeout);
      resolve(!browser[disabledKey] && typeof value === "string" && /^[0-9]{1,20}\.[0-9]{1,20}$/.test(value) ? value : undefined);
    });
  });
}
