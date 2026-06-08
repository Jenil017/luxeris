import type { Metadata } from "next";
import CustomerAuthForm from "@/components/customer-auth-form";
import InstallAppPrompt from "@/components/install-app-prompt";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  const notice =
    reset === "1"
      ? "Your password was updated. Please sign in with your new password."
      : undefined;
  return (
    <>
      <CustomerAuthForm next={next} notice={notice} />
      <InstallAppPrompt />
    </>
  );
}
