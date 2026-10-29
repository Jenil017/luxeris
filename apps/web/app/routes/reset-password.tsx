import type { Route } from "./+types/reset-password";
import { useSearchParams } from "react-router";
import ResetPasswordForm from "~/components/reset-password-form";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Reset password", noindex: true });

export default function ResetPasswordRoute() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  return <ResetPasswordForm token={token} />;
}
