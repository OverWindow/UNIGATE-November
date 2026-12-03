export const GA_MEASUREMENT_ID = "G-MNFFKP03XD";
export const GA_READY_EVENT = "topiq:analytics-ready";

type EventParams = Record<string, string | number | Record<string, string | number>[]>;
type AnalyticsWindow = Window & {
  gtag?: {
    (command: "event", name: string, params: EventParams): void;
    (command: "get", target: string, field: "client_id", callback: (value: unknown) => void): void;
  };
};

export function trackEvent(name: string, params: EventParams) {
  (window as AnalyticsWindow).gtag?.("event", name, { ...params, send_to: GA_MEASUREMENT_ID });
}

export function observeExamStats(root: HTMLElement, examFormat: "pbt" | "ibt", section: "reading" | "listening", onTracked: () => void) {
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
  const { gtag } = window as AnalyticsWindow;
  if (!gtag) return Promise.resolve(undefined);
  return new Promise(resolve => {
    const timeout = window.setTimeout(() => resolve(undefined), 300);
    gtag("get", GA_MEASUREMENT_ID, "client_id", value => {
      window.clearTimeout(timeout);
      resolve(typeof value === "string" && /^[0-9]{1,20}\.[0-9]{1,20}$/.test(value) ? value : undefined);
    });
  });
}
