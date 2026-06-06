"use client";

import { useActionState } from "react";
import { adminLogin, type AuthState } from "@/lib/actions/auth";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

export default function AdminLoginForm() {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    adminLogin,
    null,
  );

  return (
    <div className="mx-auto max-w-sm px-4 py-24 sm:px-6">
      <p className="eyebrow text-primary">Luxeris</p>
      <h1 className="mt-2 font-display text-3xl">Admin sign in</h1>

      <form action={formAction} className="mt-8 space-y-4">
        <label className="block">
          <span className="text-sm font-medium">Email</span>
          <input
            name="email"
            type="email"
            autoComplete="username"
            className={inputClass}
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            className={inputClass}
            required
          />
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
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
