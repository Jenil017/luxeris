"use client";

import { useActionState } from "react";
import Link from "next/link";
import { customerLogin, signup, type AuthState } from "@/lib/actions/auth";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

export default function CustomerAuthForm({
  mode,
  next,
}: {
  mode: "login" | "signup";
  next?: string;
}) {
  const action = mode === "signup" ? signup : customerLogin;
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    action,
    null,
  );
  const otherHref =
    mode === "signup"
      ? `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`
      : `/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">
        {mode === "signup" ? "Create account" : "Welcome back"}
      </h1>
      <p className="mt-2 text-muted">
        {mode === "signup"
          ? "Save your details and track your orders."
          : "Sign in to your account."}
      </p>

      <form action={formAction} className="mt-8 space-y-4">
        {next ? <input type="hidden" name="next" value={next} /> : null}

        {mode === "signup" ? (
          <label className="block">
            <span className="text-sm font-medium">Name</span>
            <input name="name" autoComplete="name" className={inputClass} required />
          </label>
        ) : null}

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

        {mode === "signup" ? (
          <label className="block">
            <span className="text-sm font-medium">Phone (optional)</span>
            <input
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              className={inputClass}
            />
          </label>
        ) : null}

        <label className="block">
          <span className="text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            className={inputClass}
            required
          />
        </label>

        {mode === "login" ? (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              name="remember"
              defaultChecked
              className="accent-primary"
            />
            Keep me signed in for 30 days
          </label>
        ) : null}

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
          {pending
            ? "Please wait…"
            : mode === "signup"
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        {mode === "signup" ? "Already have an account? " : "New here? "}
        <Link href={otherHref} className="text-primary hover:underline">
          {mode === "signup" ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
