"use client";

import { useActionState } from "react";
import Link from "next/link";
import { resetPassword, type AuthState } from "@/lib/actions/auth";

const inputClass =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary";

export default function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    resetPassword,
    null,
  );

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl">Reset password</h1>
        <p className="mt-4 rounded-lg bg-berry/10 px-3 py-3 text-sm text-berry">
          This reset link is missing or invalid. Please request a new one.
        </p>
        <p className="mt-6 text-sm text-muted">
          <Link href="/forgot-password" className="text-primary hover:underline">
            Request a new link
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">Set a new password</h1>
      <p className="mt-2 text-muted">
        Choose a new password for your account.
      </p>

      <form action={formAction} className="mt-8 space-y-4">
        <input type="hidden" name="token" value={token} />

        <label className="block">
          <span className="text-sm font-medium">New password</span>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            className={inputClass}
            required
            autoFocus
          />
          <span className="mt-1 block text-xs text-muted">
            At least 8 characters, with letters and numbers.
          </span>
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
          {pending ? "Updating…" : "Update password"}
        </button>
      </form>
    </div>
  );
}
