import type { Metadata } from "next";

// The cart page is a client component, so its <title> is set here. With the
// root layout's "%s · Luxeris" template this renders as "Cart · Luxeris".
export const metadata: Metadata = { title: "Cart" };

export default function CartLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
