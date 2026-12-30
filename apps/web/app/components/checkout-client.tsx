import { useEffect, useRef, useState } from "react";
import { track } from "~/lib/track";
import { Link, useNavigate } from "react-router";
import { useCart } from "~/components/cart-context";
import { formatINR, normalizeIndianPhone } from "@lux/core/format";
import { couponDiscount, findCoupon, type Coupon } from "@lux/core/coupons";
import { ShieldIcon } from "@lux/ui/icons";
import { codWithinLimit, shippingFor, STATE_NAMES } from "@lux/core/store";
import { useStore } from "~/lib/store";
import { api, ApiError } from "@lux/ui/api";
import { showError } from "@lux/ui/error-dialog";

interface CashfreeCheckoutOptions {
  paymentSessionId: string;
  redirectTarget?: "_modal" | "_self" | "_blank";
}
interface CashfreeInstance {
  checkout: (opts: CashfreeCheckoutOptions) => Promise<{
    error?: { message?: string };
    redirect?: boolean;
    paymentDetails?: unknown;
  }>;
}

declare global {
  interface Window {
    Cashfree?: (opts: { mode: "sandbox" | "production" }) => CashfreeInstance;
  }
}

function loadCashfree(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Cashfree) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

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
export type PaymentOptions = { online: boolean; cod: boolean };
type PayMethod = "cashfree" | "cod";
/** GET /cashfree/orders/:id — where an online payment stands, verified with Cashfree. */
export type CashfreeStatus =
  | { state: "paid"; number: number }
  | { state: "pending" }
  | { state: "failed" }
  | { state: "review" };
type FormField = keyof typeof EMPTY_FORM;
type FieldError = { field: FormField; message: string };


export default function CheckoutClient({ initial, payments }: { initial?: CheckoutInitial; payments: PaymentOptions }) {
  const navigate = useNavigate();
  const { lines, subtotal, hydrated, clear } = useCart();
  const store = useStore();
  const [form, setForm] = useState({ ...EMPTY_FORM, ...initial });
  const [method, setMethod] = useState<PayMethod>(payments.online ? "cashfree" : "cod");
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const discount = coupon ? couponDiscount(coupon, subtotal) : 0;
  const baseShipping = shippingFor(subtotal, store);
  const shipping = coupon?.type === "shipping" ? 0 : baseShipping;
  const total = Math.max(0, subtotal - discount) + shipping;

  // The method actually used: the chosen one while it's allowed, else the other, else none.
  const codOverLimit = payments.cod && !codWithinLimit(total, store);
  const allowed = (m: PayMethod) => (m === "cod" ? payments.cod && !codOverLimit : payments.online);
  const other: PayMethod = method === "cod" ? "cashfree" : "cod";
  const pay: PayMethod | null = allowed(method) ? method : allowed(other) ? other : null;

  // Courier check for the pincode. Advisory only: null (unknown) never blocks an order.
  // Keyed by pincode + method so a stale answer is never shown for a newer pincode.
  const deliveryKey = `${form.pincode}:${pay}`;
  const [checked, setChecked] = useState<{ key: string; serviceable: boolean | null; etaDays?: number | null } | null>(null);
  const delivery = checked?.key === deliveryKey ? checked : null;
  useEffect(() => {
    if (!/^\d{6}$/.test(form.pincode)) return;
    let live = true;
    api<{ serviceable: boolean | null; etaDays?: number | null }>(`/shipping/check?pincode=${form.pincode}&cod=${pay === "cod" ? 1 : 0}`)
      .then((r) => live && setChecked({ key: `${form.pincode}:${pay}`, ...r }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [form.pincode, pay]);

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

  async function placeOrder() {
    if (loading) return; // a double tap must never start two orders or payments
    const invalid = validate();
    setFieldError(invalid);
    if (invalid) {
      // Take the user to the field that needs fixing.
      requestAnimationFrame(() => document.getElementById(`co-${invalid.field}`)?.focus());
      return;
    }
    if (lines.length === 0 || !pay) return;

    setLoading(true);
    try {
      if (pay === "cod") {
        const ref = await saveOrder("cod");
        finishWith(ref, "cod", "cod");
        return;
      }

      type CashfreeOrderRes =
        | { demo: true; amount: number }
        | { paymentSessionId: string; cfOrderId: string; mode: "sandbox" | "production" };

      const data = await api<CashfreeOrderRes>("/cashfree/order", {
        body: {
          customer: form,
          items: lines.map((l) => ({ slug: l.slug, variantId: l.variantId, qty: l.qty })),
          couponCode: coupon?.code,
        },
      });

      if ("demo" in data && data.demo) {
        const ref = await saveOrder("cashfree");
        finishWith(ref, "demo", "cashfree");
        return;
      }

      if (!("paymentSessionId" in data)) return;

      const ok = await loadCashfree();
      if (!ok || !window.Cashfree) {
        throw new Error("Payment SDK failed to load. Check your connection.");
      }

      const cashfree = window.Cashfree({ mode: data.mode });
      const result = await cashfree.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: "_modal",
      });

      // Never trust the window's own result: a UPI payment can still be PENDING
      // when it closes, or paid after "cancel". Our server asks Cashfree.
      const status = await api<CashfreeStatus>(`/cashfree/orders/${data.cfOrderId}`);
      if (status.state === "paid") {
        finishWith(status.number, "cashfree", "cashfree");
        return;
      }
      if (status.state === "failed") {
        showError(result?.error?.message ?? "The payment wasn't completed, and no money was taken. You can try again.", {
          title: "Payment not completed",
        });
        setLoading(false);
        return;
      }
      // Pending or under review: the confirmation page keeps checking. The bag stays until it's paid.
      navigate(`/order-confirmation?cf=${data.cfOrderId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login?next=/checkout");
        return;
      }
      showError(err instanceof ApiError ? err : "We couldn't start the payment. Check your connection and try again.");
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

  const inputClass =
    "mt-1.5 min-h-12 w-full rounded-xl border bg-cream px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-berry sm:text-sm";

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
            placeOrder();
          }}
        >
          <section>
            <h2 className="font-display text-2xl">Shipping details</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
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
              <label className="block">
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
              <label className="block">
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
              <label className="block sm:col-span-2">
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
              <label className="block">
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
              <label className="block">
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
              <label className="block">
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
                {fieldError?.field !== "pincode" && delivery?.serviceable === true && delivery.etaDays ? (
                  <span className="mt-1 block text-xs text-muted">Delivers in about {delivery.etaDays} day{delivery.etaDays === 1 ? "" : "s"}</span>
                ) : null}
                {fieldError?.field !== "pincode" && delivery?.serviceable === false ? (
                  <span role="status" className="mt-1 block text-xs text-berry">
                    {pay === "cod" ? "Cash on delivery isn't available here. Choose online payment." : "Our couriers don't reach this pincode yet. Message us on WhatsApp."}
                  </span>
                ) : null}
              </label>
            </div>
          </section>

          <section className="mt-10">
            <h2 className="font-display text-2xl">Payment</h2>
            <div className="mt-5 space-y-3">
              {payments.online ? (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-card border p-4 transition-colors ${
                    pay === "cashfree" ? "border-primary bg-sage/30" : "border-line"
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="cashfree"
                    className="mt-1 accent-primary"
                    checked={pay === "cashfree"}
                    onChange={() => setMethod("cashfree")}
                  />
                  <span>
                    <span className="block font-medium">Pay online (Cashfree)</span>
                    <span className="block text-sm text-muted">
                      UPI, cards, net banking and wallets, processed by Cashfree.
                    </span>
                  </span>
                </label>
              ) : null}
              {payments.cod ? (
                <label
                  className={`flex items-start gap-3 rounded-card border p-4 transition-colors ${
                    pay === "cod" ? "border-primary bg-sage/30" : "border-line"
                  } ${codOverLimit ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="cod"
                    className="mt-1 accent-primary"
                    checked={pay === "cod"}
                    disabled={codOverLimit}
                    aria-describedby="co-cod-hint"
                    onChange={() => setMethod("cod")}
                  />
                  <span>
                    <span className="block font-medium">Cash on Delivery</span>
                    <span id="co-cod-hint" className="block text-sm text-muted">
                      {codOverLimit
                        ? `Available on orders up to ${formatINR(store.codMaxAmount)}.`
                        : "Pay in cash when your order arrives."}
                    </span>
                  </span>
                </label>
              ) : null}
              {pay ? null : (
                <p role="alert" className="rounded-card border border-line p-4 text-sm text-berry">
                  {payments.cod
                    ? `Online payment isn't available yet, and Cash on Delivery is limited to orders up to ${formatINR(store.codMaxAmount)}. Remove an item to continue, or message us on WhatsApp.`
                    : "We can't take payment for this order right now. Please message us on WhatsApp to order."}
                </p>
              )}
            </div>
          </section>
        </form>

        {/* Summary */}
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

            <button
              type="submit"
              form="checkout-form"
              disabled={loading || !hydrated || !pay}
              className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-cream transition-[background-color,transform] duration-300 hover:bg-primary-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Processing…"
                : pay !== "cashfree"
                  ? "Place order"
                  : `Pay ${formatINR(total)}`}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
              <ShieldIcon size={14} className="text-leaf" /> Secure checkout
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
