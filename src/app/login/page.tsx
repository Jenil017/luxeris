import type { Metadata } from "next";
import CustomerAuthForm from "@/components/customer-auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return <CustomerAuthForm mode="login" next={next} />;
}
