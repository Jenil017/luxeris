import type { Route } from "./+types/login";
import { useSearchParams } from "react-router";
import CustomerAuthForm from "~/components/customer-auth-form";
import InstallAppPrompt from "~/components/install-app-prompt";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Sign in", noindex: true });

export default function LoginRoute() {
  const [params] = useSearchParams();
  const next = params.get("next") ?? undefined;
  const notice =
    params.get("reset") === "1"
      ? "Your password was updated. Please sign in with your new password."
      : undefined;
  return (
    <>
      <CustomerAuthForm next={next} notice={notice} />
      <InstallAppPrompt />
    </>
  );
}
