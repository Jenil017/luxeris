"use client";

import { useActionState } from "react";
import { CATEGORIES } from "@/lib/products";
import {
  saveProduct,
  deleteProduct,
  type ProductFormState,
} from "@/lib/actions/admin";
import ImageUploader from "@/components/admin/image-uploader";
import type { ProductRow, ProductVariantRow } from "@/lib/db/schema";
import type { CategoryId } from "@/lib/types";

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

export default function ProductForm({
  product,
  variants = [],
}: {
  product?: ProductRow;
  variants?: ProductVariantRow[];
}) {
  const [state, formAction, pending] = useActionState<
    ProductFormState,
    FormData
  >(saveProduct, null);
  const errors = state?.errors ?? {};

  const cats = Object.keys(CATEGORIES) as CategoryId[];
  const variantsText = variants
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((v) => `${v.variantKey} | ${v.label} | ${v.price} | ${v.mrp}`)
    .join("\n");

  return (
    <div>
      <h1 className="font-display text-4xl">
        {product ? "Edit product" : "New product"}
      </h1>

      <form action={formAction} className="mt-8 max-w-3xl space-y-5">
        {product ? <input type="hidden" name="id" value={product.id} /> : null}

        {Object.keys(errors).length ? (
          <p className="rounded-lg bg-berry/10 px-3 py-2 text-sm text-berry">
            Please fix the highlighted fields below.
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
            <input name="badges" className={field} defaultValue={(product?.badges ?? []).join(", ")} />
          </Row>
        </div>

        <Row label="Tagline">
          <input name="tagline" className={field} defaultValue={product?.tagline} />
        </Row>
        <Row label="Short description">
          <textarea name="shortDescription" rows={2} className={field} defaultValue={product?.shortDescription} />
        </Row>

        <div className="grid gap-5 sm:grid-cols-4">
          <Row label="Price ₹" error={errors.price}>
            <input name="price" type="number" min="0" className={field} defaultValue={product?.price ?? 0} required />
          </Row>
          <Row label="MRP ₹" error={errors.mrp}>
            <input name="mrp" type="number" min="0" className={field} defaultValue={product?.mrp ?? 0} required />
          </Row>
          <Row label="Stock" error={errors.stock}>
            <input name="stock" type="number" min="0" className={field} defaultValue={product?.stock ?? 0} />
          </Row>
          <Row label="Rating" error={errors.rating}>
            <input name="rating" type="number" step="0.1" min="0" max="5" className={field} defaultValue={product?.rating ?? 0} />
          </Row>
        </div>
        <Row label="Review count" error={errors.reviewCount}>
          <input name="reviewCount" type="number" min="0" className={field} defaultValue={product?.reviewCount ?? 0} />
        </Row>

        <Row label="Primary image" hint="upload or it uses the first gallery image">
          <ImageUploader name="image" initial={product?.image} />
        </Row>
        <Row label="Gallery images" hint="shown on the product page (upload multiple)">
          <ImageUploader name="gallery" initial={product?.gallery} multiple />
        </Row>

        <Row label="Description" hint="one paragraph per line">
          <textarea name="description" rows={4} className={field} defaultValue={(product?.description ?? []).join("\n")} />
        </Row>
        <Row label="Highlights" hint="one bullet per line">
          <textarea name="highlights" rows={4} className={field} defaultValue={(product?.highlights ?? []).join("\n")} />
        </Row>
        <Row label="Ingredients">
          <textarea name="ingredients" rows={2} className={field} defaultValue={product?.ingredients ?? ""} />
        </Row>
        <Row label="How to use" hint="one step per line">
          <textarea name="howToUse" rows={3} className={field} defaultValue={(product?.howToUse ?? []).join("\n")} />
        </Row>
        <Row label="Variants" hint="one per line:  key | label | price | mrp  (leave blank if none)">
          <textarea name="variants" rows={3} className={field} defaultValue={variantsText} />
        </Row>

        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="featured" defaultChecked={product?.featured ?? false} className="accent-primary" />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="accent-primary" />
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
        <form action={deleteProduct} className="mt-6 max-w-3xl border-t border-line pt-6">
          <input type="hidden" name="id" value={product.id} />
          <button
            type="submit"
            className="rounded-full border border-berry px-5 py-2 text-sm font-medium text-berry transition-colors hover:bg-berry hover:text-cream"
          >
            Delete product
          </button>
        </form>
      ) : null}
    </div>
  );
}
