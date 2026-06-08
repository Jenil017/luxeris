"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { products, productVariants, orders, orderEvents } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import { ALL_STATUSES } from "@/lib/orders";

async function assertAdmin() {
  const s = await getSession();
  if (!s || s.role !== "admin") throw new Error("Unauthorized");
}

function lines(v: FormDataEntryValue | null): string[] {
  return String(v || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

function csv(v: FormDataEntryValue | null): string[] {
  return String(v || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseVariants(v: FormDataEntryValue | null) {
  // One per line: key | label | price | mrp
  return lines(v)
    .map((line, i) => {
      const [key, label, price, mrp] = line.split("|").map((x) => x.trim());
      return {
        variantKey: key,
        label: label || key,
        price: Number(price) || 0,
        mrp: Number(mrp) || Number(price) || 0,
        sortOrder: i,
      };
    })
    .filter((x) => x.variantKey);
}

export type ProductFormState = { errors?: Record<string, string> } | null;

export async function saveProduct(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await assertAdmin();
  const idRaw = formData.get("id");
  const id = idRaw ? Number(idRaw) : null;

  const slug = String(formData.get("slug") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const price = Number(formData.get("price"));
  const mrp = Number(formData.get("mrp"));
  const rating = Number(formData.get("rating"));
  const reviewCount = Number(formData.get("reviewCount"));
  const stock = Number(formData.get("stock"));

  // Server-side validation — fields can't be trusted from the client, and we
  // surface clear inline errors instead of silently saving bad data.
  const errors: Record<string, string> = {};
  if (!name) errors.name = "Name is required.";
  if (!slug) errors.slug = "Slug is required.";
  else if (!/^[a-z0-9-]+$/.test(slug))
    errors.slug = "Use lowercase letters, numbers and hyphens only.";
  if (!Number.isFinite(price) || price < 0)
    errors.price = "Price must be 0 or more.";
  if (!Number.isFinite(mrp) || mrp < 0) errors.mrp = "MRP must be 0 or more.";
  if (!Number.isFinite(stock) || stock < 0)
    errors.stock = "Stock must be 0 or more.";
  if (!Number.isFinite(rating) || rating < 0 || rating > 5)
    errors.rating = "Rating must be between 0 and 5.";
  if (!Number.isFinite(reviewCount) || reviewCount < 0)
    errors.reviewCount = "Review count must be 0 or more.";
  if (Object.keys(errors).length) return { errors };

  const data = {
    slug,
    name,
    category: String(formData.get("category") || "skincare"),
    tagline: String(formData.get("tagline") || ""),
    shortDescription: String(formData.get("shortDescription") || ""),
    description: lines(formData.get("description")),
    highlights: lines(formData.get("highlights")),
    ingredients: String(formData.get("ingredients") || "") || null,
    howToUse: lines(formData.get("howToUse")),
    price,
    mrp,
    rating,
    reviewCount,
    stock,
    image: String(formData.get("image") || ""),
    gallery: lines(formData.get("gallery")),
    badges: csv(formData.get("badges")),
    featured: formData.get("featured") === "on",
    active: formData.get("active") === "on",
    updatedAt: new Date(),
  };

  const variants = parseVariants(formData.get("variants"));

  let productId = id;
  if (id) {
    await db.update(products).set(data).where(eq(products.id, id));
  } else {
    const [row] = await db
      .insert(products)
      .values(data)
      .returning({ id: products.id });
    productId = row.id;
  }

  await db
    .delete(productVariants)
    .where(eq(productVariants.productId, productId!));
  if (variants.length) {
    await db
      .insert(productVariants)
      .values(variants.map((v) => ({ ...v, productId: productId! })));
  }

  revalidatePath("/admin/products");
  revalidatePath("/shop");
  redirect("/admin/products");
}

export async function deleteProduct(formData: FormData) {
  await assertAdmin();
  const id = Number(formData.get("id"));
  await db.delete(products).where(eq(products.id, id)); // cascades variants
  revalidatePath("/admin/products");
  redirect("/admin/products");
}

export async function updateOrderStatus(formData: FormData) {
  await assertAdmin();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") || "");
  if (!ALL_STATUSES.includes(status)) return;

  const note = String(formData.get("note") || "").trim() || null;
  const courier = String(formData.get("courier") || "").trim() || null;
  const trackingNumber =
    String(formData.get("trackingNumber") || "").trim() || null;

  await db
    .update(orders)
    .set({ status, courier, trackingNumber })
    .where(eq(orders.id, id));
  await db.insert(orderEvents).values({ orderId: id, status, note });

  revalidatePath(`/admin/orders/${id}`);
  revalidatePath("/admin/orders");
}
