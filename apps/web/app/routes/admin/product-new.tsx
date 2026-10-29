import type { Route } from "./+types/product-new";
import { pageMeta } from "~/lib/meta";
import ProductForm from "~/components/admin/product-form";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "New product · Admin", noindex: true });

export default function NewProductPage() {
  return <ProductForm />;
}
