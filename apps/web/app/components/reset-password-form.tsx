import PasswordInput from "@lux/ui/password-input";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, humanizeError } from "@lux/ui/api";
import { safeNext } from "~/lib/safe-next";

const inputClass =
  "mt-1.5 min-h-12 w-full rounded-xl border bg-cream px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-berry sm:text-sm";

export default function ResetPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl">Reset password</h1>
        <p role="alert" className="mt-4 rounded-lg bg-berry/10 px-3 py-3 text-sm text-berry">
          This reset link is missing or invalid. Please request a new one.
        </p>
        <p className="mt-6 text-sm text-muted">
          <Link to="/forgot-password" className="text-primary hover:underline">
            Request a new link
          </Link>
        </p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const data = await api<{ ok: boolean; next: string }>("/auth/reset-password", {
        method: "POST",
        body: new FormData(e.currentTarget),
      });
      navigate(safeNext(data.next) || "/login?reset=1");
    } catch (err) {
      setError(
        humanizeError(err, "Something went wrong. Please try again."),
      );
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <h1 className="font-display text-4xl">Set a new password</h1>
      <p className="mt-2 text-muted">Choose a new password for your account.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <input type="hidden" name="token" value={token} />

        <label className="block">
          <span className="text-sm font-medium">New password</span>
          <PasswordInput
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters, letters and numbers"
            minLength={8}
            className={inputClass}
            required
            autoFocus
          />
          <span className="mt-1 block text-xs text-muted">
            At least 8 characters, with letters and numbers.
          </span>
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
          {pending ? "Updating…" : "Update password"}
        </button>
      </form>
    </div>
  );
}
