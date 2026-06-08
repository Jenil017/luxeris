"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useCart } from "@/components/cart-context";
import { formatINR } from "@/lib/format";
import { couponDiscount, findCoupon, type Coupon } from "@/lib/coupons";
import { ShieldIcon } from "@/components/icons";

const FREE_SHIP_THRESHOLD = 699;
const SHIPPING_FEE = 49;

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

export default function CheckoutClient({
  initial,
}: {
  initial?: CheckoutInitial;
}) {
  const router = useRouter();
  const { lines, subtotal, hydrated, clear } = useCart();
  const [form, setForm] = useState({ ...EMPTY_FORM, ...initial });
  const [method, setMethod] = useState<"cashfree" | "cod">("cashfree");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const discount = coupon ? couponDiscount(coupon, subtotal) : 0;
  const baseShipping =
    subtotal === 0 ? 0 : subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
  const shipping = coupon?.type === "shipping" ? 0 : baseShipping;
  const total = Math.max(0, subtotal - discount) + shipping;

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
      setCouponMsg(
        `Add ${formatINR(found.minSubtotal - subtotal)} more to use ${found.code}.`,
      );
      return;
    }
    setCoupon(found);
    setCouponMsg(`Applied: ${found.label}`);
  }

  function update(field: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function validate(): string | null {
    if (!form.fullName.trim()) return "Please enter your full name.";
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.fullName.trim()))
      return "Please enter your name, not your email address.";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return "Please enter a valid email.";
    if (!/^[6-9]\d{9}$/.test(form.phone))
      return "Please enter a valid 10-digit Indian mobile number.";
    if (!form.address.trim()) return "Please enter your address.";
    if (!form.city.trim()) return "Please enter your city.";
    if (!form.state.trim()) return "Please enter your state.";
    if (!/^\d{6}$/.test(form.pincode))
      return "Please enter a valid 6-digit pincode.";
    return null;
  }

  // Persist the order to the database. The server recomputes prices and, for
  // Cashfree, verifies the payment was actually PAID before saving.
  async function saveOrder(cashfreeOrderId?: string): Promise<number> {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer: form,
        items: lines.map((l) => ({
          slug: l.slug,
          variantId: l.variantId,
          qty: l.qty,
        })),
        paymentMethod: method,
        couponCode: coupon?.code,
        cashfree: cashfreeOrderId ? { orderId: cashfreeOrderId } : undefined,
      }),
    });
    const data = await res.json();
    if (res.status === 401) {
      router.push("/login?next=/checkout");
      throw new Error(data.error || "Please sign in to place your order.");
    }
    if (!res.ok) throw new Error(data.error || "Could not place your order.");
    return data.number as number;
  }

  function finishWith(orderNo: number, via: string) {
    clear();
    router.push(`/order-confirmation?method=${via}&order=${orderNo}`);
  }

  async function placeOrder() {
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (lines.length === 0) return;

    setLoading(true);
    try {
      if (method === "cod") {
        const ref = await saveOrder();
        finishWith(ref, "cod");
        return;
      }

      // Create the Cashfree order on the server (amount computed server-side).
      const res = await fetch("/api/cashfree/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: form,
          items: lines.map((l) => ({
            slug: l.slug,
            variantId: l.variantId,
            qty: l.qty,
          })),
          couponCode: coupon?.code,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push("/login?next=/checkout");
        throw new Error(data.error || "Please sign in to continue to payment.");
      }
      if (!res.ok) throw new Error(data.error || "Could not start payment.");

      // Demo mode (no Cashfree keys) — record the order as paid (demo).
      if (data.demo) {
        const ref = await saveOrder();
        finishWith(ref, "demo");
        return;
      }

      const ok = await loadCashfree();
      if (!ok || !window.Cashfree) {
        throw new Error("Payment SDK failed to load. Check your connection.");
      }

      const cashfree = window.Cashfree({ mode: data.mode });
      const result = await cashfree.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: "_modal",
      });

      if (result?.error) {
        setError(result.error.message || "Payment was cancelled.");
        setLoading(false);
        return;
      }

      // Verify on the server (status must be PAID) and save the order.
      const ref = await saveOrder(data.cfOrderId);
      finishWith(ref, "cashfree");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  if (hydrated && lines.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center sm:px-6">
        <h1 className="font-display text-3xl">Your bag is empty</h1>
        <p className="mt-3 text-muted">Add something before checking out.</p>
        <Link
          href="/shop"
          className="mt-8 inline-block rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark"
        >
          Shop the collection
        </Link>
      </div>
    );
  }

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl sm:text-5xl">Checkout</h1>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_380px]">
        {/* Form */}
        <form
          id="checkout-form"
          noValidate={false}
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
                  value={form.fullName}
                  onChange={(e) => update("fullName", e.target.value)}
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Email</span>
                <input
                  type="email"
                  className={inputClass}
                  autoComplete="email"
                  required
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Phone</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className={inputClass}
                  autoComplete="tel"
                  required
                  pattern="[6-9][0-9]{9}"
                  title="Enter a valid 10-digit Indian mobile number"
                  value={form.phone}
                  onChange={(e) =>
                    update("phone", e.target.value.replace(/\D/g, ""))
                  }
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium">Address</span>
                <input
                  className={inputClass}
                  autoComplete="street-address"
                  required
                  value={form.address}
                  onChange={(e) => update("address", e.target.value)}
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">City</span>
                <input
                  className={inputClass}
                  autoComplete="address-level2"
                  required
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">State</span>
                <input
                  className={inputClass}
                  autoComplete="address-level1"
                  required
                  value={form.state}
                  onChange={(e) => update("state", e.target.value)}
                />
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
                  value={form.pincode}
                  onChange={(e) =>
                    update("pincode", e.target.value.replace(/\D/g, ""))
                  }
                />
              </label>
            </div>
          </section>

          <section className="mt-10">
            <h2 className="font-display text-2xl">Payment</h2>
            <div className="mt-5 space-y-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-card border p-4 transition-colors ${
                  method === "cashfree"
                    ? "border-primary bg-sage/30"
                    : "border-line"
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value="cashfree"
                  className="mt-1 accent-primary"
                  checked={method === "cashfree"}
                  onChange={() => setMethod("cashfree")}
                />
                <span>
                  <span className="block font-medium">Pay online (Cashfree)</span>
                  <span className="block text-sm text-muted">
                    UPI, cards, net banking & wallets — secure & instant.
                  </span>
                </span>
              </label>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-card border p-4 transition-colors ${
                  method === "cod" ? "border-primary bg-sage/30" : "border-line"
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value="cod"
                  className="mt-1 accent-primary"
                  checked={method === "cod"}
                  onChange={() => setMethod("cod")}
                />
                <span>
                  <span className="block font-medium">Cash on Delivery</span>
                  <span className="block text-sm text-muted">
                    Pay in cash when your order arrives.
                  </span>
                </span>
              </label>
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
                    <Image
                      src={line.image}
                      alt={line.name}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex flex-1 justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium leading-snug">{line.name}</p>
                      <p className="text-xs text-muted">
                        {line.variantLabel ? `${line.variantLabel} · ` : ""}Qty{" "}
                        {line.qty}
                      </p>
                    </div>
                    <span className="font-medium">
                      {formatINR(line.price * line.qty)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            {/* Coupon */}
            <div className="mt-5 border-t border-line pt-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Coupon code"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  className="w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm uppercase outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={applyCoupon}
                  className="shrink-0 rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-cream"
                >
                  Apply
                </button>
              </div>
              {couponMsg ? (
                <p
                  className={`mt-2 text-xs ${coupon ? "text-leaf" : "text-berry"}`}
                >
                  {couponMsg}
                </p>
              ) : (
                <p className="mt-2 text-xs text-muted">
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

            {error ? (
              <p className="mt-4 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              form="checkout-form"
              disabled={loading || !hydrated}
              className="mt-5 flex w-full items-center justify-center rounded-full bg-primary px-6 py-3.5 text-sm font-medium text-cream transition-all duration-200 hover:bg-primary-dark active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? "Processing…"
                : method === "cod"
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
