import type { Route } from "./+types/login";
import { pageMeta } from "~/lib/meta";
import AdminLoginForm from "~/components/admin-login-form";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Admin sign in", noindex: true });

export default function AdminLoginPage() {
  return <AdminLoginForm />;
}
