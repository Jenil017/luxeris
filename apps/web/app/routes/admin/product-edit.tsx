import { useEffect, useState } from "react";
import { useParams } from "react-router";
import type { Route } from "./+types/product-edit";
import { api, ApiError } from "~/lib/api";
import { pageMeta } from "~/lib/meta";
import ProductForm from "~/components/admin/product-form";

export const meta: Route.MetaFunction = () =>
  pageMeta({ title: "Edit product · Admin", noindex: true });

interface ProductDetail {
  id: number;
  slug: string;
  name: string;
  category: string;
  tagline: string | null;
  shortDescription: string | null;
  description: string[];
  highlights: string[];
  ingredients: string | null;
  howToUse: string[];
  price: number;
  mrp: number;
  rating: number;
  reviewCount: number;
  stock: number;
  image: string | null;
  gallery: string[];
  badges: string[];
  featured: boolean;
  active: boolean;
}

interface ProductVariant {
  id: number;
  productId: number;
  variantKey: string;
  label: string;
  price: number;
  mrp: number;
  sortOrder: number;
}

interface ProductDetailResponse {
  product: ProductDetail;
  variants: ProductVariant[];
}

export default function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ProductDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) return;
    api<ProductDetailResponse>(`/admin/products/${id}`)
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof ApiError ? err.message : "Failed to load product.");
        }
      });
  }, [id]);

  if (notFound) {
    return (
      <div className="py-16 text-center">
        <p className="font-display text-2xl">Product not found</p>
        <p className="mt-2 text-sm text-muted">This product may have been deleted.</p>
      </div>
    );
  }

  if (error) {
    return <p className="mt-10 text-sm text-berry">{error}</p>;
  }

  if (!data) {
    return (
      <div>
        <div className="h-10 w-48 animate-pulse rounded bg-cream-dark" />
        <div className="mt-8 max-w-3xl space-y-4">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-cream-dark" />
          ))}
        </div>
      </div>
    );
  }

  return <ProductForm product={data.product} variants={data.variants} />;
}
