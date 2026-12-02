import { useId, type ReactNode, type RefObject } from "react";
import { useApp } from "@/app/providers";
import { trackEvent } from "@/lib/analytics";

type Flow = "credit_topup" | "plus_checkout" | "plan_change";

const copy = {
  ko: {
    title: "결제 주의사항",
    recommendation: "가능하면 한국 외 국가에서 발급한 카드를 사용해 주세요.",
    details: "자세히 보기",
    explanation: "TOPIQ는 Stripe를 통해 결제를 처리합니다. 한국에서 발급한 카드로 결제할 때 해외원화결제(DCC)가 적용되면, 결제 금액의 약 3~8%가 추가 수수료로 부과될 수 있습니다.",
    back: "돌아가기",
    continue: "계속하기",
  },
  en: {
    title: "Payment notice",
    recommendation: "If possible, use a card issued outside South Korea.",
    details: "See details",
    explanation: "TOPIQ processes payments through Stripe. If Dynamic Currency Conversion (DCC) to Korean won applies, an additional fee of about 3–8% of the payment amount may be charged.",
    back: "Go back",
    continue: "Continue",
  },
  id: {
    title: "Informasi pembayaran",
    recommendation: "Jika memungkinkan, gunakan kartu yang diterbitkan di luar Korea Selatan.",
    details: "Lihat detail",
    explanation: "TOPIQ memproses pembayaran melalui Stripe. Jika konversi mata uang dinamis (DCC) ke won Korea berlaku, biaya tambahan sekitar 3–8% dari jumlah pembayaran dapat dikenakan.",
    back: "Kembali",
    continue: "Lanjutkan",
  },
};

export function showPaymentNotice(dialog: HTMLDialogElement | null, flow: Flow) {
  if (!dialog || dialog.open) return;
  dialog.querySelector("details")?.removeAttribute("open");
  dialog.showModal();
  trackEvent("payment_notice_view", { payment_flow: flow });
}

export default function PaymentNoticeDialog({ dialog, flow, onConfirm, title, confirmLabel, busy, children }: {
  dialog: RefObject<HTMLDialogElement | null>;
  flow: Flow;
  onConfirm: () => void;
  title?: string;
  confirmLabel?: string;
  busy?: boolean;
  children?: ReactNode;
}) {
  const { language } = useApp();
  const t = copy[language];
  const titleId = useId();
  const descriptionId = useId();

  function finish(confirmed: boolean) {
    if (!dialog.current?.open || (confirmed && busy)) return;
    dialog.current.close();
    trackEvent(confirmed ? "payment_notice_continue" : "payment_notice_dismiss", { payment_flow: flow });
    if (confirmed) onConfirm();
  }

  return <dialog ref={dialog} className="billing-contact-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); finish(false); }}>
    <h2 id={titleId}>{title ?? t.title}</h2>
    {children}
    {title && <h3 className="payment-notice-heading">{t.title}</h3>}
    <p id={descriptionId}>{t.recommendation}</p>
    <details className="payment-notice-details" onToggle={event => {
      if (event.currentTarget.open && dialog.current?.open) trackEvent("payment_notice_details", { payment_flow: flow });
    }}>
      <summary>{t.details}</summary>
      <p>{t.explanation}</p>
    </details>
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className="button credits-secondary" onClick={() => finish(false)}>{t.back}</button>
      <button type="button" className="button button-primary" disabled={busy} onClick={() => finish(true)}>{confirmLabel ?? t.continue}</button>
    </div>
  </dialog>;
}
