"use client";

import { useActionState } from "react";
import Link from "next/link";
import { customerLogin, type AuthState } from "@/lib/actions/auth";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

export default function CustomerAuthForm({
  next,
  notice,
}: {
  next?: string;
  notice?: string;
}) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    customerLogin,
    null,
  );

  const signupHref = `/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  const forgotHref = "/forgot-password";

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">Welcome back</h1>
      <p className="mt-2 text-muted">Sign in to your account.</p>

      {notice ? (
        <p className="mt-6 rounded-lg bg-sage/40 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      <form action={formAction} className="mt-8 space-y-4">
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
              href={forgotHref}
              className="-my-1.5 py-1.5 text-xs text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            className={inputClass}
            required
          />
        </label>

        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            name="remember"
            defaultChecked
            className="accent-primary"
          />
          Keep me signed in for 30 days
        </label>

        {state?.error ? (
          <p className="rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
            {state.error}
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
        <Link href={signupHref} className="text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
