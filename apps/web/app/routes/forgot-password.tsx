import type { Route } from "./+types/forgot-password";
import ForgotPasswordForm from "~/components/forgot-password-form";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Forgot password", noindex: true });

export default function ForgotPasswordRoute() {
  return <ForgotPasswordForm />;
}
