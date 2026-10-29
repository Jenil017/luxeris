import { useState } from "react";
import { useNavigate } from "react-router";
import { CATEGORIES } from "@lux/core/products";
import type { CategoryId } from "@lux/core/types";
import { api, ApiError } from "~/lib/api";
import ImageUploader from "~/components/admin/image-uploader";

const field =
  "mt-1.5 w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm outline-none focus:border-primary";

function Row({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
  error?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      {children}
      {error ? <span className="mt-1 block text-xs text-berry">{error}</span> : null}
    </label>
  );
}

// Local types matching the API response shape (no server-only @lux/core/db imports).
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

export default function ProductForm({
  product,
  variants = [],
}: {
  product?: ProductDetail;
  variants?: ProductVariant[];
}) {
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const cats = Object.keys(CATEGORIES) as CategoryId[];
  const variantsText = variants
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((v) => `${v.variantKey} | ${v.label} | ${v.price} | ${v.mrp}`)
    .join("\n");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    setGlobalError(null);
    try {
      await api("/admin/products", { method: "POST", body: new FormData(e.currentTarget) });
      navigate("/admin/products");
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const body = err.body as { errors?: Record<string, string> } | null;
        if (body?.errors) setErrors(body.errors);
        else setGlobalError(err.message);
      } else {
        setGlobalError(err instanceof ApiError ? err.message : "Failed to save product.");
      }
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    if (!product || !window.confirm("Delete this product? This cannot be undone.")) return;
    setDeleting(true);
    try {
      await api(`/admin/products/${product.id}`, { method: "DELETE" });
      navigate("/admin/products");
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : "Delete failed.");
      setDeleting(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-4xl">{product ? "Edit product" : "New product"}</h1>

      <form onSubmit={handleSubmit} className="mt-8 max-w-3xl space-y-5">
        {product ? <input type="hidden" name="id" value={product.id} /> : null}

        {(Object.keys(errors).length > 0 || globalError) ? (
          <p className="rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
            {globalError ?? "Please fix the highlighted fields below."}
          </p>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2">
          <Row label="Name" error={errors.name}>
            <input name="name" className={field} defaultValue={product?.name} required />
          </Row>
          <Row label="Slug" hint="URL id, e.g. rosemary-shampoo" error={errors.slug}>
            <input name="slug" className={field} defaultValue={product?.slug} required />
          </Row>
          <Row label="Category">
            <select name="category" className={field} defaultValue={product?.category ?? "skincare"}>
              {cats.map((c) => (
                <option key={c} value={c}>
                  {CATEGORIES[c].name}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Badges" hint="comma separated, e.g. Bestseller, New">
            <input
              name="badges"
              className={field}
              defaultValue={(product?.badges ?? []).join(", ")}
            />
          </Row>
        </div>

        <Row label="Tagline">
          <input name="tagline" className={field} defaultValue={product?.tagline ?? ""} />
        </Row>
        <Row label="Short description">
          <textarea
            name="shortDescription"
            rows={2}
            className={field}
            defaultValue={product?.shortDescription ?? ""}
          />
        </Row>

        <div className="grid gap-5 sm:grid-cols-4">
          <Row label="Price ₹" error={errors.price}>
            <input
              name="price"
              type="number"
              min="0"
              className={field}
              defaultValue={product?.price ?? 0}
              required
            />
          </Row>
          <Row label="MRP ₹" error={errors.mrp}>
            <input
              name="mrp"
              type="number"
              min="0"
              className={field}
              defaultValue={product?.mrp ?? 0}
              required
            />
          </Row>
          <Row label="Stock" error={errors.stock}>
            <input
              name="stock"
              type="number"
              min="0"
              className={field}
              defaultValue={product?.stock ?? 0}
            />
          </Row>
          <Row label="Rating" error={errors.rating}>
            <input
              name="rating"
              type="number"
              step="0.1"
              min="0"
              max="5"
              className={field}
              defaultValue={product?.rating ?? 0}
            />
          </Row>
        </div>
        <Row label="Review count" error={errors.reviewCount}>
          <input
            name="reviewCount"
            type="number"
            min="0"
            className={field}
            defaultValue={product?.reviewCount ?? 0}
          />
        </Row>

        <Row label="Primary image" hint="upload or it uses the first gallery image">
          <ImageUploader name="image" initial={product?.image} />
        </Row>
        <Row label="Gallery images" hint="shown on the product page (upload multiple)">
          <ImageUploader name="gallery" initial={product?.gallery} multiple />
        </Row>

        <Row label="Description" hint="one paragraph per line">
          <textarea
            name="description"
            rows={4}
            className={field}
            defaultValue={(product?.description ?? []).join("\n")}
          />
        </Row>
        <Row label="Highlights" hint="one bullet per line">
          <textarea
            name="highlights"
            rows={4}
            className={field}
            defaultValue={(product?.highlights ?? []).join("\n")}
          />
        </Row>
        <Row label="Ingredients">
          <textarea
            name="ingredients"
            rows={2}
            className={field}
            defaultValue={product?.ingredients ?? ""}
          />
        </Row>
        <Row label="How to use" hint="one step per line">
          <textarea
            name="howToUse"
            rows={3}
            className={field}
            defaultValue={(product?.howToUse ?? []).join("\n")}
          />
        </Row>
        <Row label="Variants" hint="one per line:  key | label | price | mrp  (leave blank if none)">
          <textarea name="variants" rows={3} className={field} defaultValue={variantsText} />
        </Row>

        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="featured"
              defaultChecked={product?.featured ?? false}
              className="accent-primary"
            />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="active"
              defaultChecked={product?.active ?? true}
              className="accent-primary"
            />
            Active (visible in store)
          </label>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-primary px-7 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark disabled:opacity-60"
        >
          {pending ? "Saving…" : product ? "Save changes" : "Create product"}
        </button>
      </form>

      {product ? (
        <div className="mt-6 max-w-3xl border-t border-line pt-6">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-full border border-berry px-5 py-2 text-sm font-medium text-berry transition-colors hover:bg-berry hover:text-cream disabled:opacity-60"
          >
            {deleting ? "Deleting…" : "Delete product"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
