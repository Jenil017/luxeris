import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, humanizeError } from "@lux/ui/api";
import { setTokens, type TokenPair } from "@lux/ui/session";
import PasswordInput from "@lux/ui/password-input";
import { safeNext } from "~/lib/safe-next";

const inputClass =
  "mt-1.5 min-h-12 w-full rounded-xl border bg-cream px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-berry sm:text-sm";

export default function CustomerAuthForm({
  next,
  notice,
}: {
  next?: string;
  notice?: string;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const signupHref = `/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const fd = new FormData(e.currentTarget);
    const remember = fd.get("remember") === "on";
    try {
      const data = await api<TokenPair & { next: string }>("/auth/login", {
        method: "POST",
        body: fd,
      });
      setTokens(data, remember);
      navigate(safeNext(data.next) || "/account");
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
      <h1 className="font-display text-4xl">Welcome back</h1>
      <p className="mt-2 text-muted">Sign in to your account.</p>

      {notice ? (
        <p className="mt-6 rounded-lg bg-sage/40 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {next ? <input type="hidden" name="next" value={next} /> : null}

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
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Password</span>
            <Link
              to="/forgot-password"
              className="-my-1.5 py-1.5 text-xs text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            name="password"
            autoComplete="current-password"
            placeholder="Your password"
            className={inputClass}
            required
          />
        </label>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-muted">
          <input
            type="checkbox"
            name="remember"
            defaultChecked
            className="size-5 accent-primary"
          />
          Keep me signed in for 30 days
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
          {pending ? "Please wait…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        New here?{" "}
        <Link to={signupHref} className="text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
