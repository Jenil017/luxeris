import type { Route } from "./+types/signup";
import { useSearchParams } from "react-router";
import SignupForm from "~/components/signup-form";
import { pageMeta } from "~/lib/meta";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Create account", noindex: true });

export default function SignupRoute() {
  const [params] = useSearchParams();
  const next = params.get("next") ?? undefined;
  return <SignupForm next={next} />;
}
