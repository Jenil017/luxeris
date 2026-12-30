import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "@lux/ui/api";
import { showError } from "@lux/ui/error-dialog";
import { setTokens } from "@lux/ui/session";
import PasswordInput from "@lux/ui/password-input";
import { safeNext } from "~/lib/safe-next";
import { normalizeIndianPhone } from "@lux/core/format";

const inputClass =
  "mt-1.5 min-h-12 w-full rounded-xl border bg-cream px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-berry sm:text-sm";

// `error` comes back with a 200 (wrong or expired code, account exists): show it.
type SignupState =
  | { step: "details"; error?: string }
  | { step: "otp"; email: string; next: string; notice?: string; error?: string }
  | null;

type SignupResponse =
  | { step: "details"; error?: string }
  | { step: "otp"; email: string; next: string; notice?: string; error?: string }
  | { step: "done"; accessToken: string; refreshToken: string; next: string };

export default function SignupForm({ next }: { next?: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<SignupState>(null);
  const [pending, setPending] = useState(false);

  const loginHref = `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const onOtpStep = state?.step === "otp";

  async function submit(fd: FormData) {
    setPending(true);
    try {
      const data = await api<SignupResponse>("/auth/signup", {
        method: "POST",
        body: fd,
      });
      if (data.step === "done") {
        setTokens(data, true);
        navigate(safeNext(data.next) || "/account");
        return;
      }
      setState(data);
    } catch (err) {
      showError(err);
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submit(new FormData(e.currentTarget));
  }

  function handleResend() {
    if (state?.step !== "otp") return;
    const fd = new FormData();
    fd.set("intent", "resend");
    fd.set("email", state.email);
    fd.set("next", state.next);
    submit(fd);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">
        {onOtpStep ? "Verify your email" : "Create account"}
      </h1>
      <p className="mt-2 text-muted">
        {onOtpStep
          ? "Enter the 6-digit code we emailed you."
          : "Save your details and track your orders."}
      </p>

      {state?.error ? (
        <p role="alert" className="mt-6 rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
          {state.error}
        </p>
      ) : null}

      {state?.step === "otp" && state.notice && !state.error ? (
        <p className="mt-6 rounded-lg bg-sage/40 px-3 py-2 text-sm text-primary">
          {state.notice}
        </p>
      ) : null}

      {onOtpStep ? (
        /* Step 2 — OTP. Keyed so React mounts fresh inputs instead of reusing step 1's
           (an uncontrolled input kept the typed email in the code box). */
        <form key="otp" method="post" onSubmit={handleSubmit} className="mt-8 space-y-4">
          <input type="hidden" name="intent" value="verify" />
          <input type="hidden" name="email" value={state.email} />
          <input type="hidden" name="next" value={state.next} />

          <label className="block">
            <span className="text-sm font-medium">Verification code</span>
            <input
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              required
              autoFocus
              placeholder="123456"
              className={`${inputClass} tracking-[0.5em] text-center text-lg`}
            />
          </label>

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-full bg-primary px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            {pending ? "Verifying…" : "Verify & create account"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={pending}
            className="w-full py-2 text-sm text-primary hover:underline disabled:opacity-60"
          >
            Resend code
          </button>
        </form>
      ) : (
        /* Step 1 — details */
        <form key="details" method="post" onSubmit={handleSubmit} className="mt-8 space-y-4">
          <input type="hidden" name="intent" value="start" />
          {next ? <input type="hidden" name="next" value={next} /> : null}

          <label className="block">
            <span className="text-sm font-medium">Name</span>
            <input name="name" autoComplete="name" className={inputClass} required />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Email</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              className={inputClass}
              required
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Phone (optional)</span>
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              onInput={(e) => {
                e.currentTarget.value = normalizeIndianPhone(e.currentTarget.value);
              }}
              pattern="[6-9][0-9]{9}"
              title="Enter a valid 10-digit Indian mobile number"
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium">Password</span>
            <PasswordInput
              name="password"
              autoComplete="new-password"
              placeholder="At least 8 characters, letters and numbers"
              minLength={8}
              className={inputClass}
              required
            />
            <span className="mt-1 block text-xs text-muted">
              At least 8 characters, with letters and numbers.
            </span>
          </label>

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-full bg-primary px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            {pending ? "Sending code…" : "Continue"}
          </button>
        </form>
      )}

      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link to={loginHref} className="text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
