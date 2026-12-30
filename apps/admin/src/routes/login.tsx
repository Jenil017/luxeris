import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { api } from "@lux/ui/api";
import { showError } from "@lux/ui/error-dialog";
import { setTokens, useSession, type TokenPair } from "@lux/ui/session";
import PasswordInput from "@lux/ui/password-input";
import { Button } from "../components/ui/button";
import { controlClass, Field } from "../components/ui/field";

export default function Login() {
  const session = useSession();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  if (session?.role === "admin") return <Navigate to="/" replace />;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    try {
      // The API also returns `next`, a storefront-era path; this app always lands on its dashboard.
      const pair = await api<TokenPair>("/auth/admin/login", { method: "POST", body: new FormData(e.currentTarget) });
      setTokens(pair);
      navigate("/", { replace: true });
    } catch (err) {
      showError(err, { title: "Couldn't sign in", fallback: "We couldn't sign you in. Please try again." });
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <img src="/logo.svg" alt="Luxeris" width={130} height={30} className="h-[30px] w-auto" />
        <h1 className="mt-6 font-sans text-xl font-semibold tracking-tight">Sign in to the admin</h1>
        <p className="mt-1 text-sm text-muted">Orders, products and customers for the store.</p>

        <form method="post" onSubmit={handleSubmit} className="mt-6 rounded-xl border border-line bg-white p-5 sm:p-6">
          <Field label="Email" required>
            {(p) => (
              <input {...p} name="email" type="email" autoComplete="username" placeholder="e.g. owner@luxeris.in" className={controlClass} />
            )}
          </Field>
          <Field label="Password" required>
            {(p) => (
              <PasswordInput {...p} name="password" autoComplete="current-password" placeholder="e.g. your admin password" className={controlClass} />
            )}
          </Field>
          <Button type="submit" variant="primary" loading={pending} className="mt-1 w-full">
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
