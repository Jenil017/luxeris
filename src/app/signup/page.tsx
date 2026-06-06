import type { Metadata } from "next";
import CustomerAuthForm from "@/components/customer-auth-form";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return <CustomerAuthForm mode="signup" next={next} />;
}
