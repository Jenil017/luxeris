import { useEffect, useRef, useState } from "react";
import { track } from "~/lib/track";
import { Link, useNavigate } from "react-router";
import { useCart } from "~/components/cart-context";
import { formatINR, normalizeIndianPhone } from "@lux/core/format";
import { couponDiscount, findCoupon, type Coupon } from "@lux/core/coupons";
import { ArrowLeftIcon, LockIcon, ShieldIcon } from "@lux/ui/icons";
import { codWithinLimit, shippingFor, STATE_NAMES } from "@lux/core/store";
import { useStore } from "~/lib/store";
import { api, ApiError } from "@lux/ui/api";
import { showError } from "@lux/ui/error-dialog";
import { PaymentMethods, loadCashfree, type CashfreeMode, type CfComponent, type PayVia, type Waiting } from "~/components/cashfree-pay";

const EMPTY_FORM = {
  fullName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
};

export type CheckoutInitial = Partial<typeof EMPTY_FORM>;
/** Which payment methods the API accepts for this customer (from /account/checkout). */
export type PaymentOptions = { online: boolean; cod: boolean; mode?: CashfreeMode };
/** A saved address from the customer's address book (newest default first). */
export interface SavedAddress {
  id: number;
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}
type CashfreeOrderRes =
  | { demo: true; amount: number }
  | { paymentSessionId: string; cfOrderId: string; mode: CashfreeMode };

const WAIT_TEXT: Partial<Record<PayVia, string>> = {
  "upi-id": "Approve the payment request in your UPI app.",
  "upi-qr": "Scan the QR code with any UPI app.",
  "upi-app": "Finish the payment in your UPI app.",
};
/** How long we keep a shown UPI QR open before asking the customer to show a fresh one. */
const QR_MS = 5 * 60_000;
type Delivery = { serviceable: boolean | null; etaDays?: number | null };
type PayMethod = "cashfree" | "cod";
/** GET /cashfree/orders/:id — where an online payment stands, verified with Cashfree. */
export type CashfreeStatus =
  | { state: "paid"; number: number }
  | { state: "pending" }
  | { state: "failed" }
  | { state: "review" };
type FormField = keyof typeof EMPTY_FORM;
type FieldError = { field: FormField; message: string };


export default function CheckoutClient({
  initial,
  saved = [],
  payments,
}: {
  initial?: CheckoutInitial;
  saved?: SavedAddress[];
  payments: PaymentOptions;
}) {
  const navigate = useNavigate();
  const { lines, subtotal, hydrated, clear } = useCart();
  const store = useStore();
  const [form, setForm] = useState({ ...EMPTY_FORM, ...initial });
  const [step, setStep] = useState<"address" | "payment">("address");
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  // Online payment: one Cashfree order is reused while the checkout is unchanged.
  const session = useRef<{ key: string; data: CashfreeOrderRes } | null>(null);
  const attempt = useRef(0);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [resetKey, setResetKey] = useState(0);
  // Saved addresses: the chosen one replaces the address fields until "Edit" or "New address".
  const savedMatch = saved.find((a) => a.address === form.address && a.pincode === form.pincode && a.city === form.city);
  const [editing, setEditing] = useState(false);
  const showAddressFields = editing || !savedMatch;

  const discount = coupon ? couponDiscount(coupon, subtotal) : 0;
  const baseShipping = shippingFor(subtotal, store);
  const shipping = coupon?.type === "shipping" ? 0 : baseShipping;
  const total = Math.max(0, subtotal - discount) + shipping;

  // Courier checks for the pincode (any delivery, and COD). Advisory only: null
  // (unknown) never blocks an order. Keyed by pincode so a stale answer never shows.
  const [checked, setChecked] = useState<{ pincode: string; any: Delivery; cod: Delivery | null } | null>(null);
  const delivery = checked?.pincode === form.pincode ? checked : null;
  useEffect(() => {
    if (!/^\d{6}$/.test(form.pincode)) return;
    let live = true;
    const check = (cod: 0 | 1) => api<Delivery>(`/shipping/check?pincode=${form.pincode}&cod=${cod}`);
    Promise.all([check(0), payments.cod ? check(1) : null])
      .then(([any, cod]) => live && setChecked({ pincode: form.pincode, any, cod }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [form.pincode, payments.cod]);

  const codOverLimit = !codWithinLimit(total, store);
  const codNote = codOverLimit
    ? `Cash on Delivery is available on orders up to ${formatINR(store.codMaxAmount)}.`
    : delivery?.cod?.serviceable === false
      ? "Cash on Delivery isn't available at this pincode."
      : "Pay in cash when your order arrives.";
  const codAllowed = payments.cod && !codOverLimit && delivery?.cod?.serviceable !== false;
  const canPay = payments.online || codAllowed;

  // One checkout_start per visit to the page, once the bag is known.
  const started = useRef(false);
  useEffect(() => {
    if (!hydrated || lines.length === 0 || started.current) return;
    started.current = true;
    track({ name: "checkout_start", value: total });
  }, [hydrated, lines.length, total]);

  function applyCoupon() {
    setCouponMsg(null);
    const found = findCoupon(couponInput);
    if (!found) {
      setCoupon(null);
      setCouponMsg("That code isn't valid.");
      return;
    }
    if (found.minSubtotal && subtotal < found.minSubtotal) {
      setCoupon(null);
      setCouponMsg(`Add ${formatINR(found.minSubtotal - subtotal)} more to use ${found.code}.`);
      return;
    }
    setCoupon(found);
    setCouponMsg(`Applied: ${found.label}`);
  }

  function chooseAddress(a: SavedAddress | null) {
    setEditing(!a);
    setFieldError(null);
    setForm((f) =>
      a
        ? { ...f, fullName: a.name, phone: a.phone, address: a.address, city: a.city, state: a.state, pincode: a.pincode }
        : { ...f, address: "", city: "", state: "", pincode: "" },
    );
    if (!a) requestAnimationFrame(() => document.getElementById("co-address")?.focus());
  }

  function update(field: FormField, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
    if (fieldError?.field === field) setFieldError(null);
  }

  // Accessible field state: invalid flag, message id, and the message itself.
  const fieldProps = (name: FormField) => ({
    id: `co-${name}`,
    "aria-invalid": fieldError?.field === name || undefined,
    "aria-describedby": fieldError?.field === name ? `co-${name}-error` : undefined,
  });
  const fieldMessage = (name: FormField) =>
    fieldError?.field === name ? (
      <span id={`co-${name}-error`} role="alert" className="mt-1.5 block text-sm text-berry">
        {fieldError.message}
      </span>
    ) : null;

  function validate(): FieldError | null {
    const fail = (field: FormField, message: string): FieldError => ({ field, message });
    if (!form.fullName.trim()) return fail("fullName", "Enter your full name.");
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.fullName.trim()))
      return fail("fullName", "Enter your name here, not your email address.");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return fail("email", "Enter a valid email, like name@gmail.com.");
    if (!/^[6-9]\d{9}$/.test(form.phone))
      return fail("phone", "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
    if (!form.address.trim()) return fail("address", "Enter your house number and street.");
    if (!form.city.trim()) return fail("city", "Enter your city.");
    if (!form.state.trim()) return fail("state", "Choose your state.");
    if (!/^\d{6}$/.test(form.pincode)) return fail("pincode", "Enter your 6-digit pincode.");
    return null;
  }

  /** COD, or the demo online checkout outside production (paid orders come from the Cashfree status check). */
  async function saveOrder(paymentMethod: PayMethod): Promise<number> {
    const data = await api<{ number: number }>("/orders", {
      body: {
        customer: form,
        items: lines.map((l) => ({ slug: l.slug, variantId: l.variantId, qty: l.qty })),
        paymentMethod,
        couponCode: coupon?.code,
      },
    });
    return data.number;
  }

  function finishWith(orderNo: number, via: string, paymentMethod: PayMethod) {
    track({ name: "order_placed", value: total, paymentMethod });
    clear();
    navigate(`/order-confirmation?method=${via}&order=${orderNo}`);
  }

  /** Validates the shipping form; on failure takes the user to the field that needs fixing. */
  function checkForm(): boolean {
    const invalid = validate();
    setFieldError(invalid);
    if (invalid && invalid.field !== "email") setEditing(true); // the field may be folded into a saved address
    if (invalid) requestAnimationFrame(() => document.getElementById(`co-${invalid.field}`)?.focus());
    return !invalid;
  }

  /** The Cashfree order for this exact checkout, created once and reused for retries. */
  async function cashfreeSession(): Promise<CashfreeOrderRes> {
    const body = {
      customer: form,
      items: lines.map((l) => ({ slug: l.slug, variantId: l.variantId, qty: l.qty })),
      couponCode: coupon?.code,
    };
    const key = JSON.stringify(body);
    if (session.current?.key !== key) session.current = { key, data: await api<CashfreeOrderRes>("/cashfree/order", { body }) };
    return session.current.data;
  }

  async function payOnline(component: CfComponent, via: PayVia) {
    const mine = ++attempt.current;
    setLoading(true);
    try {
      const data = await cashfreeSession();
      if ("demo" in data) {
        const ref = await saveOrder("cashfree");
        finishWith(ref, "demo", "cashfree");
        return;
      }
      const cashfree = await loadCashfree(data.mode);
      const text = WAIT_TEXT[via];
      setWaiting(text ? { via, text, until: via === "upi-qr" ? Date.now() + QR_MS : undefined } : null);
      if (via === "upi-qr") {
        setTimeout(() => {
          if (mine !== attempt.current) return;
          endAttempt();
          showError("That QR code has expired. Show a new one to pay.", { title: "QR code expired" });
        }, QR_MS);
      }
      const result = await cashfree.pay({
        paymentMethod: component,
        paymentSessionId: data.paymentSessionId,
        redirect: "if_required", // card OTP, UPI and QR stay on this page; net banking goes to the bank and back
        redirectTarget: "_self",
      });
      if (mine !== attempt.current) return; // cancelled meanwhile
      if (result.redirect) return; // leaving for the bank; the confirmation page takes over on return

      // Never trust the SDK's own result: a UPI payment can still be PENDING,
      // or paid after an error. Our server asks Cashfree.
      const status = await api<CashfreeStatus>(`/cashfree/orders/${data.cfOrderId}`);
      if (mine !== attempt.current) return;
      if (status.state === "paid") {
        finishWith(status.number, "cashfree", "cashfree");
        return;
      }
      if (status.state === "failed") {
        showError(result.error?.message ?? "The payment wasn't completed, and no money was taken. You can try again.", {
          title: "Payment not completed",
        });
        endAttempt();
        return;
      }
      // Pending or under review: the confirmation page keeps checking. The bag stays until it's paid.
      navigate(`/order-confirmation?cf=${data.cfOrderId}`);
    } catch (err) {
      if (mine !== attempt.current) return;
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login?next=/checkout");
        return;
      }
      console.error("Payment start failed:", err);
      showError(err instanceof ApiError ? err : "We couldn't start the payment. Check your connection and try again.");
      endAttempt();
    }
  }

  /** Back to an editable checkout with fresh payment fields. */
  function endAttempt() {
    attempt.current++;
    setWaiting(null);
    setLoading(false);
    setResetKey((k) => k + 1);
  }

  /** A method's Pay button was pressed on the payment step. */
  function payWithButton(component: CfComponent, via: PayVia) {
    if (loading || lines.length === 0) return;
    if (!checkForm()) return setStep("address");
    void payOnline(component, via);
  }

  function continueToPayment() {
    if (!hydrated || lines.length === 0 || !checkForm()) return;
    setStep("payment");
    window.scrollTo({ top: 0 });
  }

  async function placeCod() {
    if (loading || lines.length === 0) return; // a double tap must never place two orders
    if (!checkForm()) return setStep("address");
    setLoading(true);
    try {
      const ref = await saveOrder("cod");
      finishWith(ref, "cod", "cod");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login?next=/checkout");
        return;
      }
      showError(err instanceof ApiError ? err : "We couldn't place your order. Check your connection and try again.");
      setLoading(false);
    }
  }

  if (hydrated && lines.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center sm:px-6">
        <h1 className="font-display text-3xl">Your bag is empty</h1>
        <p className="mt-3 text-muted">Add something before checking out.</p>
        <Link
          to="/shop"
          className="mt-8 inline-block rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Shop the collection
        </Link>
      </div>
    );
  }

  const eta = delivery?.any.serviceable === true ? delivery.any.etaDays : null;
  const deliveryNote = eta ? (
    <span className="mt-1 block text-xs text-muted">
      Delivers in about {eta} day{eta === 1 ? "" : "s"}
    </span>
  ) : delivery?.any.serviceable === false ? (
    <span role="status" className="mt-1 block text-xs text-berry">
      Our couriers don&apos;t reach this pincode yet. Message us on WhatsApp.
    </span>
  ) : null;

  const summary = (
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-card border border-line bg-cream-dark p-6">
            <h2 className="font-display text-2xl">Your order</h2>
            <ul className="mt-5 space-y-4">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-3">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-cream">
                    <img
                      src={line.image}
                      alt={line.name}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-1 justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium leading-snug">{line.name}</p>
                      <p className="text-xs text-muted">
                        {line.variantLabel ? `${line.variantLabel} · ` : ""}Qty {line.qty}
                      </p>
                    </div>
                    <span className="font-medium">{formatINR(line.price * line.qty)}</span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Coupon */}
            <div className="mt-5 border-t border-line pt-4">
              <label htmlFor="coupon" className="text-sm font-medium">
                Coupon code
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="coupon"
                  type="text"
                  autoComplete="off"
                  aria-describedby="coupon-msg"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  className="min-h-11 w-full rounded-xl border bg-cream px-3 text-base uppercase outline-none focus:border-ink sm:text-sm"
                />
                <button
                  type="button"
                  onClick={applyCoupon}
                  className="min-h-11 shrink-0 rounded-xl border border-ink px-4 text-sm font-medium text-ink transition-colors hover:bg-ink hover:text-cream"
                >
                  Apply
                </button>
              </div>
              {couponMsg ? (
                <p id="coupon-msg" role="status" className={`mt-2 text-sm ${coupon ? "text-leaf" : "text-berry"}`}>
                  {couponMsg}
                </p>
              ) : (
                <p id="coupon-msg" className="mt-2 text-xs text-muted">
                  Try <span className="font-medium">WELCOME10</span> for 10% off.
                </p>
              )}
            </div>

            <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd>{formatINR(subtotal)}</dd>
              </div>
              {discount > 0 ? (
                <div className="flex justify-between text-leaf">
                  <dt>Discount ({coupon?.code})</dt>
                  <dd>−{formatINR(discount)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">Shipping</dt>
                <dd>{shipping === 0 ? "Free" : formatINR(shipping)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd>{formatINR(total)}</dd>
              </div>
            </dl>

            {step === "address" ? (
              <>
                {canPay ? null : (
                  <p role="alert" className="mt-5 text-sm text-berry">
                    {payments.cod
                      ? `Online payment isn't available yet, and Cash on Delivery is limited to orders up to ${formatINR(store.codMaxAmount)}. Remove an item to continue, or message us on WhatsApp.`
                      : "We can't take payment for this order right now. Please message us on WhatsApp to order."}
                  </p>
                )}
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={!hydrated || !canPay}
                  className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-cream transition-[background-color,transform] duration-300 hover:bg-primary-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Continue to payment
                </button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
                  <ShieldIcon size={14} className="text-leaf" /> Secure checkout
                </p>
              </>
            ) : null}
          </div>
        </aside>
  );

  const inputClass =
    "mt-1.5 min-h-12 w-full rounded-xl border bg-cream px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-berry sm:text-sm";

  if (step === "payment") {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => setStep("address")}
              aria-label="Back to shipping details"
              className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-cream-dark disabled:opacity-60"
            >
              <ArrowLeftIcon />
            </button>
            <h1 className="font-display text-2xl sm:text-4xl">Complete payment</h1>
          </div>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-sage/60 px-3 py-1.5 text-xs font-medium">
            <LockIcon size={14} className="text-leaf" /> Secure
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl bg-cream-dark px-4 py-3 text-sm">
          <span className="text-muted">Delivering to</span>
          <span className="min-w-0 flex-1 break-words">
            <span className="font-medium">{form.fullName}</span>, {form.address}, {form.city} {form.pincode}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => setStep("address")}
            className="min-h-11 font-medium text-primary underline-offset-4 hover:underline"
          >
            Change
          </button>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <PaymentMethods
            mode={payments.online ? (payments.mode ?? "production") : null}
            amount={total}
            busy={loading}
            waiting={waiting}
            resetKey={resetKey}
            cod={{ show: payments.cod, allowed: codAllowed, note: codNote }}
            onPay={payWithButton}
            onCod={placeCod}
            onCancelWait={endAttempt}
          />
          {summary}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl sm:text-5xl">Checkout</h1>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_380px]">
        {/* Form */}
        <form
          id="checkout-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            continueToPayment();
          }}
        >
          <section>
            <h2 className="font-display text-2xl">Shipping details</h2>
            {saved.length > 0 ? (
              <fieldset className="mt-5">
                <legend className="text-sm font-medium">Deliver to</legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {saved.map((a) => {
                    const active = savedMatch?.id === a.id && !editing;
                    return (
                      <label
                        key={a.id}
                        className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-card border p-4 text-sm transition-colors ${
                          active ? "border-primary bg-sage/30" : "border-line hover:border-line-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="saved-address"
                          className="mt-0.5 shrink-0 accent-primary"
                          checked={active}
                          disabled={loading}
                          onChange={() => chooseAddress(a)}
                        />
                        <span className="min-w-0">
                          <span className="block font-medium">{a.name}</span>
                          <span className="mt-0.5 block break-words text-muted">
                            {a.address}, {a.city}, {a.state} {a.pincode}
                          </span>
                          <span className="mt-0.5 block tabular-nums text-muted">{a.phone}</span>
                        </span>
                      </label>
                    );
                  })}
                  <label
                    className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-card border border-dashed p-4 text-sm transition-colors ${
                      showAddressFields && !savedMatch ? "border-primary bg-sage/30" : "border-line-strong hover:border-ink"
                    }`}
                  >
                    <input
                      type="radio"
                      name="saved-address"
                      className="shrink-0 accent-primary"
                      checked={showAddressFields && !savedMatch}
                      disabled={loading}
                      onChange={() => chooseAddress(null)}
                    />
                    <span className="font-medium">Use a new address</span>
                  </label>
                </div>
                {savedMatch && !editing ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => setEditing(true)}
                    className="mt-3 min-h-11 text-sm font-medium underline underline-offset-4"
                  >
                    Edit this address
                  </button>
                ) : null}
                {savedMatch && !editing ? deliveryNote : null}
              </fieldset>
            ) : null}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className={`block sm:col-span-2 ${showAddressFields ? "" : "hidden"}`}>
                <span className="text-sm font-medium">Full name</span>
                <input
                  className={inputClass}
                  autoComplete="name"
                  required
                  {...fieldProps("fullName")}
                  value={form.fullName}
                  onChange={(e) => update("fullName", e.target.value)}
                />
                {fieldMessage("fullName")}
              </label>
              <label className={`block ${showAddressFields ? "" : "sm:col-span-2"}`}>
                <span className="text-sm font-medium">Email</span>
                <input
                  type="email"
                  className={inputClass}
                  autoComplete="email"
                  required
                  {...fieldProps("email")}
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                />
                {fieldMessage("email")}
              </label>
              <label className={`block ${showAddressFields ? "" : "hidden"}`}>
                <span className="text-sm font-medium">Phone</span>
                <input
                  type="tel"
                  inputMode="tel"
                  className={inputClass}
                  autoComplete="tel-national"
                  required
                  pattern="[6-9][0-9]{9}"
                  title="Enter a valid 10-digit Indian mobile number"
                  {...fieldProps("phone")}
                  value={form.phone}
                  onChange={(e) => update("phone", normalizeIndianPhone(e.target.value))}
                />
                {fieldMessage("phone")}
              </label>
              <label className={`block sm:col-span-2 ${showAddressFields ? "" : "hidden"}`}>
                <span className="text-sm font-medium">Address</span>
                <input
                  className={inputClass}
                  autoComplete="street-address"
                  required
                  {...fieldProps("address")}
                  value={form.address}
                  onChange={(e) => update("address", e.target.value)}
                />
                {fieldMessage("address")}
              </label>
              <label className={`block ${showAddressFields ? "" : "hidden"}`}>
                <span className="text-sm font-medium">City</span>
                <input
                  className={inputClass}
                  autoComplete="address-level2"
                  required
                  {...fieldProps("city")}
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                />
                {fieldMessage("city")}
              </label>
              <label className={`block ${showAddressFields ? "" : "hidden"}`}>
                <span className="text-sm font-medium">State</span>
                <select
                  className={inputClass}
                  autoComplete="address-level1"
                  required
                  {...fieldProps("state")}
                  value={form.state}
                  onChange={(e) => update("state", e.target.value)}
                >
                  <option value="" disabled>
                    Choose state
                  </option>
                  {STATE_NAMES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                {fieldMessage("state")}
              </label>
              <label className={`block ${showAddressFields ? "" : "hidden"}`}>
                <span className="text-sm font-medium">Pincode</span>
                <input
                  inputMode="numeric"
                  maxLength={6}
                  className={inputClass}
                  autoComplete="postal-code"
                  required
                  pattern="[0-9]{6}"
                  title="Enter a valid 6-digit pincode"
                  {...fieldProps("pincode")}
                  value={form.pincode}
                  onChange={(e) => update("pincode", e.target.value.replace(/\D/g, ""))}
                />
                {fieldMessage("pincode")}
                {fieldError?.field !== "pincode" ? deliveryNote : null}
              </label>
            </div>
          </section>

        </form>

        {summary}
      </div>
    </div>
  );
}
