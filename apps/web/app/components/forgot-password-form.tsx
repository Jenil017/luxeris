import { useState } from "react";
import { Link } from "react-router";
import { api, humanizeError } from "@lux/ui/api";

const inputClass =
  "mt-1.5 min-h-12 w-full rounded-xl border bg-cream px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-berry sm:text-sm";

export default function ForgotPasswordForm() {
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const data = await api<{ notice: string }>("/auth/forgot-password", {
        method: "POST",
        body: new FormData(e.currentTarget),
      });
      setNotice(data.notice);
    } catch (err) {
      setError(
        humanizeError(err, "Something went wrong. Please try again."),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">Forgot password</h1>
      <p className="mt-2 text-muted">
        Enter your email and we&apos;ll send you a link to reset your password.
      </p>

      {notice ? (
        <p className="mt-6 rounded-lg bg-sage/40 px-3 py-3 text-sm text-primary">
          {notice}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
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

          {error ? (
            <p role="alert" className="rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-full bg-primary px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            {pending ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-sm text-muted">
        <Link to="/login" className="text-primary hover:underline">
          ← Back to sign in
        </Link>
      </p>
    </div>
  );
}
