import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatINR } from "@lux/core/format";
import { BankIcon, CardIcon, CashIcon, QrIcon, ShieldIcon } from "@lux/ui/icons";

// The "Complete payment" step: our own method picker and forms built from
// Cashfree Elements (cashfree.js v3). Card numbers, CVVs and UPI IDs are typed
// into Cashfree's iframes, never into our DOM.

export type CashfreeMode = "sandbox" | "production";
interface CfData {
  complete?: boolean;
  error?: { message?: string };
}
export interface CfComponent {
  mount: (selector: string) => void;
  destroy: () => void;
  isComplete: () => boolean;
  on: (event: "change" | "invalid" | "click" | "loaderror", cb: (d: CfData) => void) => void;
}
export interface CfPayResult {
  error?: { message?: string };
  redirect?: boolean;
  paymentDetails?: unknown;
}
interface CashfreeInstance {
  create: (name: string, options: object) => CfComponent;
  pay: (options: {
    paymentMethod: CfComponent;
    paymentSessionId: string;
    redirect: "if_required";
    redirectTarget: "_self";
  }) => Promise<CfPayResult>;
}

declare global {
  interface Window {
    Cashfree?: (opts: { mode: CashfreeMode }) => CashfreeInstance;
  }
}

let sdk: Promise<CashfreeInstance> | null = null;
/** Loads cashfree.js once and creates the one instance the page uses. */
export function loadCashfree(mode: CashfreeMode): Promise<CashfreeInstance> {
  sdk ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.onload = () => (window.Cashfree ? resolve(window.Cashfree({ mode })) : reject(new Error("no sdk")));
    script.onerror = () => {
      sdk = null; // let a later attempt retry
      script.remove();
      reject(new Error("Payment form failed to load. Check your connection."));
    };
    document.body.appendChild(script);
  });
  return sdk;
}

export type PayVia = "upi-app" | "upi-id" | "upi-qr" | "card" | "netbanking";
/** A payment the customer is finishing elsewhere (UPI app, QR scan). */
export interface Waiting {
  via: PayVia;
  text: string;
  /** When the shown QR stops being accepted (ms since epoch). */
  until?: number;
}

export interface CodOption {
  show: boolean;
  allowed: boolean;
  /** What COD means here, or why it's unavailable. */
  note: string;
}

type Method = "upi" | "card" | "netbanking" | "cod";
type PayAction = "cod" | { via: PayVia; key: string; required: readonly (readonly [string, string])[] };
// Codes from Cashfree's net banking appendix. The first six get tiles.
const BANKS = [
  ["SBINR", "SBI"],
  ["HDFCR", "HDFC Bank"],
  ["ICICR", "ICICI Bank"],
  ["UTIBR", "Axis Bank"],
  ["KKBKR", "Kotak Bank"],
  ["BARBR", "Bank of Baroda"],
  ["PUNBR", "Punjab National Bank"],
  ["UBINR", "Union Bank of India"],
  ["CNRBR", "Canara Bank"],
  ["INDBR", "IndusInd Bank"],
  ["IDFBR", "IDFC FIRST Bank"],
  ["YESBR", "Yes Bank"],
] as const;
const UPI_APPS = [
  ["gpay", "Google Pay"],
  ["phonepe", "PhonePe"],
  ["paytm", "Paytm"],
] as const;
const CARD_FIELDS = [
  ["holder", "cardHolder", "Enter the name printed on your card."],
  ["number", "cardNumber", "Enter a valid card number."],
  ["expiry", "cardExpiry", "Enter the expiry date as MM/YY."],
  ["cvv", "cardCvv", "Enter the 3 or 4-digit CVV."],
] as const;

// Inside Cashfree's iframes our CSS doesn't apply: theme colours as plain values.
const FIELD_STYLE = {
  base: { fontSize: "16px", color: "#2b1a1c", fontFamily: "system-ui, sans-serif", "::placeholder": { color: "#76605f" } },
  invalid: { color: "#8b2630" },
};

// Matches our primary pill button (theme primary, cream text).
const BANK_BUTTON_STYLE = {
  base: { backgroundColor: "#b8162f", color: "#fcfafa", borderRadius: "999px", fontSize: "14px", fontWeight: "500", fontFamily: "system-ui, sans-serif", minHeight: "48px", justifyContent: "center", textAlign: "center", ":hover": { backgroundColor: "#991327" } },
};

/** True while the media query matches. */
function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** mm:ss left until `until`. */
function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((until - now) / 1000));
  return (
    <span className="font-semibold tabular-nums">
      {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
    </span>
  );
}

// A QR-shaped pattern shown blurred until the real code is requested (decoration only).
const FAKE_QR = Array.from({ length: 21 * 21 }, (_, i) => [i % 21, Math.floor(i / 21)] as const).filter(([x, y]) => {
  const inFinder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
  if (!inFinder) return (((x * 73856093) ^ (y * 19349663)) >>> 0) % 7 < 3;
  const cx = x % 14;
  const cy = y % 14;
  return cx === 0 || cx === 6 || cy === 0 || cy === 6 || (cx > 1 && cx < 5 && cy > 1 && cy < 5);
});

export function PaymentMethods({
  mode,
  amount,
  busy,
  waiting,
  resetKey,
  cod,
  onPay,
  onCod,
  onCancelWait,
}: {
  /** Null when online payment isn't available. */
  mode: CashfreeMode | null;
  amount: number;
  busy: boolean;
  waiting: Waiting | null;
  /** Bumped after a cancelled or failed attempt so fresh fields are mounted. */
  resetKey: number;
  cod: CodOption;
  onPay: (component: CfComponent, via: PayVia) => void;
  onCod: () => void;
  onCancelWait: () => void;
}) {
  const [method, setMethod] = useState<Method>(mode ? "upi" : "cod");
  const wide = useMedia("(min-width: 1024px)");
  const touch = useMedia("(pointer: coarse)");
  const [bank, setBank] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [hiddenApps, setHiddenApps] = useState<string[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  // The mounted Cashfree components by key, for the pay buttons.
  const [parts, setParts] = useState<Record<string, CfComponent>>({});
  // Buttons inside Cashfree's iframes call the latest onPay, not the one from when they were mounted.
  const onPayRef = useRef(onPay);
  useEffect(() => {
    onPayRef.current = onPay;
  });

  const setError = (key: string, message: string) => setErrors((e) => (e[key] === message ? e : { ...e, [key]: message }));

  // Mount the chosen method's Cashfree fields; destroy them when it changes.
  // `wide` is a dependency because the mount points move between layouts.
  useEffect(() => {
    if (!mode || method === "cod") return;
    let live = true;
    const made: CfComponent[] = [];
    loadCashfree(mode)
      .then((cf) => {
        if (!live) return;
        setLoadFailed(false);
        setErrors({});
        const mounted: Record<string, CfComponent> = {};
        const make = (key: string, name: string, values: object = {}) => {
          const c = cf.create(name, { values, style: FIELD_STYLE });
          c.on("invalid", (d) => setError(key, d.error?.message ?? "Check this field."));
          c.on("change", (d) => d.complete && setError(key, ""));
          c.mount(`#cf-${key}`);
          made.push(c);
          mounted[key] = c;
          return c;
        };
        if (method === "card") {
          for (const [key, name] of CARD_FIELDS) make(key, name);
        } else if (method === "netbanking") {
          if (bank) {
            // The bank's own Cashfree button is the pay button: it only works while visible.
            const label = BANKS.find(([code]) => code === bank)?.[1] ?? "your bank";
            const nb = cf.create("netbanking", {
              values: { netbankingBankName: bank, buttonText: `Pay ${formatINR(amount)} with ${label}`, buttonIcon: true },
              style: BANK_BUTTON_STYLE,
            });
            nb.on("click", () => onPayRef.current(nb, "netbanking"));
            nb.mount("#cf-bank");
            made.push(nb);
          }
        } else {
          if (touch) {
            for (const [app, label] of UPI_APPS) {
              const c = make(app, "upiApp", { upiApp: app, buttonText: label, buttonIcon: true });
              c.on("click", () => onPayRef.current(c, "upi-app"));
              // Not installed or not supported here: hide its button.
              c.on("loaderror", () => setHiddenApps((h) => (h.includes(app) ? h : [...h, app])));
            }
          } else {
            make("qr", "upiQr", { size: "176px" });
          }
          make("upiId", "upiCollect", { placeholder: "yourname@okaxis" });
        }
        setParts(mounted);
      })
      .catch(() => live && setLoadFailed(true));
    return () => {
      live = false;
      made.forEach((c) => c.destroy());
    };
  }, [mode, method, bank, amount, touch, wide, resetKey]);

  /** Pays with `payKey` once every required component is complete; otherwise shows what's missing. */
  function payWith(via: PayVia, payKey: string, required: readonly (readonly [string, string])[]) {
    const ok = required.map(([key, message]) => parts[key]?.isComplete() || (setError(key, message), false));
    const c = parts[payKey];
    if (ok.every(Boolean) && c) onPay(c, via);
  }

  const fieldBox =
    "mt-1.5 flex min-h-12 flex-col justify-center rounded-xl border border-line-strong bg-cream px-4 transition-colors focus-within:border-ink";
  // A Cashfree mount point (inner div: the SDK overrides its size) with no React
  // children, so React never touches the iframe inside.
  const field = (key: string, label: string, className = "") => (
    <div key={`${key}-${resetKey}`} className={className}>
      <span className="text-sm font-medium">{label}</span>
      <div className={fieldBox}>
        <div id={`cf-${key}`} aria-label={label} />
      </div>
      {errors[key] ? (
        <span role="alert" className="mt-1.5 block text-sm text-berry">
          {errors[key]}
        </span>
      ) : null}
    </div>
  );
  // Pay buttons name their action as data; the handler reads the mounted components at click time.
  const payButton = (label: string, action: PayAction, disabled = false) => (
    <button
      type="button"
      onClick={() => (action === "cod" ? onCod() : payWith(action.via, action.key, action.required))}
      disabled={busy || disabled}
      className="flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-cream transition-[background-color,transform] duration-200 hover:bg-primary-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy && !waiting ? "Processing…" : label}
    </button>
  );
  const waitingBox = (via: PayVia) =>
    waiting?.via === via ? (
      <div role="status" className="flex items-center justify-between gap-3 rounded-xl bg-sage/60 p-3 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-ink/30 border-t-ink motion-reduce:animate-none" />
          {waiting.text}
        </span>
        <button type="button" onClick={onCancelWait} className="min-h-11 shrink-0 font-medium underline underline-offset-4">
          Cancel
        </button>
      </div>
    ) : null;
  const payLabel = `Pay ${formatINR(amount)}`;

  const upiPanel = (
    <div className="space-y-6">
      {touch ? (
        <div>
          <h3 className="font-medium">Pay with a UPI app</h3>
          <div className="mt-3 grid gap-2">
            {UPI_APPS.map(([app]) =>
              hiddenApps.includes(app) ? null : (
                <div key={`${app}-${resetKey}`} className="min-h-12">
                  <div id={`cf-${app}`} />
                </div>
              ),
            )}
          </div>
          <div className="mt-3">{waitingBox("upi-app")}</div>
        </div>
      ) : (
        <div className="mx-auto max-w-xs text-center">
          <h3 className="text-lg font-medium">Scan QR and pay</h3>
          <div className="mt-4 rounded-card border border-line bg-cream px-6 pb-5 pt-4">
            <p className="text-xs font-medium text-muted">Amount</p>
            <p className="mt-0.5 text-xl font-semibold tabular-nums">{formatINR(amount)}</p>
            <div className="relative mx-auto mt-4 h-44 w-44">
              <div key={`qr-${resetKey}`} className="absolute inset-0 grid place-items-center">
                <div id="cf-qr" />
              </div>
              {waiting?.via === "upi-qr" ? null : (
                <div className="absolute inset-0 grid place-items-center bg-cream">
                  <svg viewBox="0 0 21 21" aria-hidden className="absolute inset-0 h-full w-full text-ink/70 blur-[3px]">
                    {FAKE_QR.map(([x, y]) => (
                      <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
                    ))}
                  </svg>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => payWith("upi-qr", "qr", [])}
                    className="relative min-h-11 rounded-xl border border-line-strong bg-cream px-4 text-sm font-semibold shadow-sm transition-colors hover:border-ink disabled:opacity-60"
                  >
                    {busy ? "Loading…" : "Show QR code"}
                  </button>
                </div>
              )}
            </div>
            <p className="mt-4 text-xs text-muted">Google Pay, PhonePe, Paytm, BHIM or any UPI app</p>
          </div>
          {waiting?.via === "upi-qr" ? (
            <div role="status" className="mt-4 text-sm">
              {waiting.until ? (
                <p>
                  QR valid for <Countdown until={waiting.until} /> minutes
                </p>
              ) : null}
              <p className="mt-1 text-muted">Keep this page open until the payment is done.</p>
              <button type="button" onClick={onCancelWait} className="mt-1 min-h-11 font-medium underline underline-offset-4">
                Pay another way
              </button>
            </div>
          ) : null}
        </div>
      )}

      <div className="flex items-center gap-3 text-xs text-muted">
        <span aria-hidden className="h-px flex-1 bg-line" />
        or pay with your UPI ID
        <span aria-hidden className="h-px flex-1 bg-line" />
      </div>
      <div className="space-y-3">
        {field("upiId", "UPI ID")}
        <p className="text-xs text-muted">We&apos;ll send a request to your UPI app. Approve it there to finish.</p>
        {waitingBox("upi-id") ?? payButton(payLabel, { via: "upi-id", key: "upiId", required: [["upiId", "Enter your UPI ID, like name@okaxis."]] })}
      </div>
    </div>
  );

  const cardPanel = (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {field("number", "Card number", "sm:col-span-2")}
        {field("expiry", "Expiry (MM/YY)")}
        {field("cvv", "CVV")}
        {field("holder", "Name on card", "sm:col-span-2")}
      </div>
      <p className="text-xs text-muted">Your bank may ask for an OTP to confirm the payment.</p>
      {payButton(payLabel, { via: "card", key: "number", required: CARD_FIELDS.map(([key, , message]) => [key, message] as const) })}
    </div>
  );

  const netbankingPanel = (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-sm font-medium">Popular banks</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {BANKS.slice(0, 6).map(([code, name]) => (
            <button
              key={code}
              type="button"
              disabled={busy}
              aria-pressed={bank === code}
              onClick={() => setBank(code)}
              className={`flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-3 text-left text-sm font-medium transition-colors ${
                bank === code ? "border-primary bg-sage/40" : "border-line hover:border-line-strong"
              }`}
            >
              <BankIcon size={18} className="shrink-0 text-muted" />
              <span className="min-w-0 leading-tight">{name}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="text-sm font-medium">Other banks</span>
        <select
          value={BANKS.slice(6).some(([code]) => code === bank) ? bank : ""}
          disabled={busy}
          onChange={(e) => setBank(e.target.value)}
          className="mt-1.5 min-h-12 w-full rounded-xl border border-line-strong bg-cream px-4 text-base outline-none focus:border-ink sm:text-sm"
        >
          <option value="">Choose another bank</option>
          {BANKS.slice(6).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted">You&apos;ll sign in on your bank&apos;s secure page, then come straight back here.</p>
      {bank ? (
        <div key={`${bank}-${resetKey}`} className={`min-h-12 ${busy ? "pointer-events-none opacity-60" : ""}`}>
          <div id="cf-bank" />
        </div>
      ) : (
        payButton("Choose your bank", "cod", true)
      )}
    </div>
  );

  const codPanel = (
    <div className="space-y-4">
      <p className="text-sm text-muted">{cod.note}</p>
      {payButton(`Place order · ${formatINR(amount)}`, "cod", !cod.allowed)}
    </div>
  );

  const rows: { id: Method; label: string; sub: string; icon: ReactNode; panel: ReactNode; off?: boolean }[] = [
    ...(mode
      ? [
          { id: "upi" as const, label: "UPI", sub: "Pay by any UPI app", icon: <QrIcon />, panel: upiPanel },
          { id: "card" as const, label: "Credit / Debit card", sub: "Visa, Mastercard, RuPay", icon: <CardIcon />, panel: cardPanel },
          { id: "netbanking" as const, label: "Net banking", sub: "All major banks", icon: <BankIcon />, panel: netbankingPanel },
        ]
      : []),
    ...(cod.show
      ? [
          {
            id: "cod" as const,
            label: "Cash on Delivery",
            sub: cod.allowed ? "Pay when it arrives" : "Unavailable for this order",
            icon: <CashIcon />,
            panel: codPanel,
            off: !cod.allowed,
          },
        ]
      : []),
  ];
  const active = rows.find((r) => r.id === method) ?? rows[0];
  if (!active) return null;

  const rowButton = (r: (typeof rows)[number]) => (
    <button
      key={r.id}
      type="button"
      role="tab"
      aria-selected={active.id === r.id}
      disabled={busy}
      onClick={() => setMethod(r.id)}
      className={`flex w-full min-w-0 items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed ${
        active.id === r.id ? "border-primary bg-sage/40" : "border-line hover:border-line-strong"
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${active.id === r.id ? "text-primary" : "text-muted"}`}>{r.icon}</span>
      <span className="min-w-0">
        <span className={`block font-medium ${r.off ? "text-muted" : ""}`}>{r.label}</span>
        <span className={`mt-0.5 block text-xs ${r.off ? "text-berry" : "text-muted"}`}>{r.sub}</span>
      </span>
    </button>
  );

  return (
    <div className="space-y-4">
      {wide ? (
        <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-5">
          <div role="tablist" aria-label="Payment method" aria-orientation="vertical" className="space-y-2">
            {rows.map(rowButton)}
          </div>
          <div role="tabpanel" aria-label={active.label} className="rounded-card border border-line p-6">
            {active.panel}
          </div>
        </div>
      ) : (
        // Phones and tablets: an accordion; the chosen method opens under its own row.
        <div role="tablist" aria-label="Payment method" className="space-y-2">
          {rows.map((r) => (
            <div key={r.id}>
              {rowButton(r)}
              {active.id === r.id ? (
                <div role="tabpanel" aria-label={r.label} className="px-1 pb-4 pt-5">
                  {r.panel}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {loadFailed ? (
        <p role="alert" className="text-sm text-berry">
          We couldn&apos;t load the secure payment form. Check your connection and refresh the page.
        </p>
      ) : null}
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <ShieldIcon size={14} className="mt-px shrink-0 text-leaf" />
        Card and UPI details go straight to Cashfree Payments over an encrypted connection. We never see or store them.
      </p>
    </div>
  );
}
