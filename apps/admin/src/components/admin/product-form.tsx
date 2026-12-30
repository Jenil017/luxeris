import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@lux/ui/api";
import { Button, ButtonLink } from "../ui/button";
import { Checkbox, controlClass, Field, textareaClass } from "../ui/field";
import { Panel } from "../ui/page";
import { toast } from "../ui/toast";
import { qk } from "../../lib";
import type { ProductDetail } from "../../types";
import ImageUploader from "./image-uploader";
import VariantEditor from "./variant-editor";
import { useMasters } from "../../use-config";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel title={title}>
      <div className="grid grid-cols-1 gap-x-4 p-4 pb-2 sm:grid-cols-2 sm:p-5 sm:pb-3">{children}</div>
    </Panel>
  );
}

const wide = "sm:col-span-2";

/** Create (no `detail`) or edit. Uncontrolled inputs posted as FormData, the shape the API parses. */
export default function ProductForm({ detail }: { detail?: ProductDetail }) {
  const p = detail?.product;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: (body: FormData) => api<{ ok: true; id: number }>("/admin/products", { method: "POST", body }),
    onSuccess: async ({ id }) => {
      setErrors({});
      await queryClient.invalidateQueries({ queryKey: qk.lists("products") });
      await queryClient.invalidateQueries({ queryKey: qk.stats });
      if (p) {
        await queryClient.invalidateQueries({ queryKey: qk.product(String(id)) });
        toast("Changes saved.");
      } else {
        toast("Product created.");
        navigate(`/products/${id}`, { replace: true });
      }
    },
    onError: (err) => {
      setErrors(err instanceof ApiError ? err.fieldErrors : {});
      // Let the errors render, then take the reader to the first one.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(new FormData(e.currentTarget));
  }

  const setError = (key: string) => (msg: string | undefined) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (msg) next[key] = msg;
      else delete next[key];
      return next;
    });

  // Active entries, plus the product's own one if it was since switched off.
  const pick = (rows: ReturnType<typeof useMasters>, current?: string | null) => rows.filter((r) => r.active || r.key === current);
  const categories = pick(useMasters("category"), p?.category);
  const taxClasses = pick(useMasters("tax_class"), p?.taxClass);
  const hasSizes = (detail?.variants.length ?? 0) > 0;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4">
      {p ? <input type="hidden" name="id" value={p.id} /> : null}

      <Section title="Basics">
        <Field label="Name" required error={errors.name}>
          {(a) => <input {...a} name="name" defaultValue={p?.name} maxLength={200} placeholder="e.g. Pomegranate Night Cream" className={controlClass} />}
        </Field>
        <Field label="Slug" required error={errors.slug} hint="Lowercase letters, numbers and hyphens — used in the store URL">
          {(a) => (
            <input
              {...a}
              name="slug"
              defaultValue={p?.slug}
              pattern="[a-z0-9\-]{1,120}"
              placeholder="e.g. pomegranate-night-cream"
              autoCapitalize="none"
              spellCheck={false}
              className={controlClass}
            />
          )}
        </Field>
        <Field label="Category" required error={errors.category}>
          {(a) => (
            <select {...a} name="category" defaultValue={p?.category ?? ""} className={controlClass}>
              <option value="" disabled>
                Choose a category
              </option>
              {categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Tax class" error={errors.taxClass} hint="HSN code and GST rate printed on invoices">
          {(a) => (
            <select {...a} name="taxClass" defaultValue={p?.taxClass ?? ""} className={controlClass}>
              <option value="">Not set</option>
              {taxClasses.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label} · HSN {String(t.data.hsn ?? "")}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="SKU" error={errors.sku} hint={hasSizes ? "Sizes have their own SKUs below" : "Your stock code, e.g. LX-NC-50"}>
          {(a) => <input {...a} name="sku" defaultValue={p?.sku ?? ""} maxLength={40} disabled={hasSizes} placeholder="e.g. LX-NC-50" className={`${controlClass} uppercase disabled:bg-cream-dark`} />}
        </Field>
        <Field label="Badges" hint="Comma separated">
          {(a) => <input {...a} name="badges" defaultValue={(p?.badges ?? []).join(", ")} placeholder="e.g. Bestseller, New" className={controlClass} />}
        </Field>
        <Field label="Tagline" className={wide}>
          {(a) => <input {...a} name="tagline" defaultValue={p?.tagline} maxLength={200} placeholder="e.g. Overnight repair for tired, dull skin" className={controlClass} />}
        </Field>
        <Field label="Short description" className={wide} hint="Shown on product cards">
          {(a) => (
            <textarea
              {...a}
              name="shortDescription"
              rows={2}
              defaultValue={p?.shortDescription}
              maxLength={500}
              placeholder="e.g. A rich night cream with pomegranate extract that softens skin while you sleep."
              className={textareaClass}
            />
          )}
        </Field>
      </Section>

      <Section title="Pricing & stock">
        <Field label="Price (₹)" required error={errors.price} hint={hasSizes ? "Taken from the cheapest size" : "What the customer pays"}>
          {(a) => <input {...a} name="price" type="number" inputMode="numeric" min={0} step={1} defaultValue={p?.price} placeholder="e.g. 899" className={controlClass} />}
        </Field>
        <Field label="MRP (₹)" required error={errors.mrp} hint="Shown struck through when higher than the price">
          {(a) => <input {...a} name="mrp" type="number" inputMode="numeric" min={0} step={1} defaultValue={p?.mrp} placeholder="e.g. 1199" className={controlClass} />}
        </Field>
        {p ? null : (
          <Field label="Opening stock" error={errors.openingStock} hint="Units on hand now. Sizes take theirs below. Later changes: Adjust stock">
            {(a) => <input {...a} name="openingStock" type="number" inputMode="numeric" min={0} step={1} defaultValue={0} placeholder="e.g. 25" className={controlClass} />}
          </Field>
        )}
        <Field label="Packed weight (g)" required error={errors.weightGrams} hint="One unit in its box; sets the courier charge">
          {(a) => <input {...a} name="weightGrams" type="number" inputMode="numeric" min={10} max={20000} step={10} defaultValue={p?.weightGrams ?? 300} placeholder="e.g. 250" className={controlClass} />}
        </Field>
        <Field label="Rating" error={errors.rating} hint="0 to 5">
          {(a) => <input {...a} name="rating" type="number" inputMode="decimal" min={0} max={5} step={0.1} defaultValue={p?.rating} placeholder="e.g. 4.6" className={controlClass} />}
        </Field>
        <Field label="Review count" error={errors.reviewCount}>
          {(a) => <input {...a} name="reviewCount" type="number" inputMode="numeric" min={0} step={1} defaultValue={p?.reviewCount} placeholder="e.g. 120" className={controlClass} />}
        </Field>
      </Section>

      <Section title="Images">
        <Field label="Primary image" error={errors.image} hint="JPEG, PNG, WebP, AVIF or GIF up to 5 MB. Empty uses the first gallery image." className={wide}>
          {(a) => <ImageUploader id={a.id} describedBy={a["aria-describedby"]} name="image" initial={p?.image ? [p.image] : []} onError={setError("image")} />}
        </Field>
        <Field label="Gallery" error={errors.gallery} hint="Shown on the product page, in this order" className={wide}>
          {(a) => <ImageUploader id={a.id} describedBy={a["aria-describedby"]} name="gallery" initial={p?.gallery ?? []} multiple onError={setError("gallery")} />}
        </Field>
      </Section>

      <Section title="Product page content">
        <Field label="Description" hint="One paragraph per line" className={wide}>
          {(a) => (
            <textarea
              {...a}
              name="description"
              rows={4}
              defaultValue={(p?.description ?? []).join("\n")}
              placeholder={"e.g. Pomegranate and shea butter restore moisture overnight.\nWake up to softer, brighter skin."}
              className={textareaClass}
            />
          )}
        </Field>
        <Field label="Highlights" hint="One bullet per line">
          {(a) => (
            <textarea {...a} name="highlights" rows={4} defaultValue={(p?.highlights ?? []).join("\n")} placeholder={"e.g. Deeply hydrating\nNon-greasy finish"} className={textareaClass} />
          )}
        </Field>
        <Field label="How to use" hint="One step per line">
          {(a) => (
            <textarea {...a} name="howToUse" rows={4} defaultValue={(p?.howToUse ?? []).join("\n")} placeholder={"e.g. Cleanse your face\nMassage a pea-sized amount in"} className={textareaClass} />
          )}
        </Field>
        <Field label="Ingredients" className={wide}>
          {(a) => (
            <textarea {...a} name="ingredients" rows={2} defaultValue={p?.ingredients ?? ""} placeholder="e.g. Aqua, Punica Granatum Extract, Butyrospermum Parkii Butter…" className={textareaClass} />
          )}
        </Field>
      </Section>

      <Panel title="Sizes">
        <div className="p-4 sm:p-5">
          <p className="mb-3 text-sm text-muted">Sold in more than one size or pack? Add each with its own price, SKU and stock. Leave empty for a single size.</p>
          <VariantEditor saved={detail?.variants ?? []} error={errors.variants} describedBy="variants-msg" />
        </div>
      </Panel>

      <Section title="Returns and exchanges">
        <div className="pb-4">
          <Checkbox name="returnable" label="Returnable" hint="Customers can ask to return it for a refund" defaultChecked={p?.returnable ?? false} />
        </div>
        <div className="pb-4">
          <Checkbox name="exchangeable" label="Exchangeable" hint="Customers can ask for a replacement" defaultChecked={p?.exchangeable ?? false} />
        </div>
        <Field label="Window (days after delivery)" error={errors.returnWindowDays} hint="How long a request stays open, 0 to 90">
          {(a) => <input {...a} name="returnWindowDays" type="number" inputMode="numeric" min={0} max={90} defaultValue={p?.returnWindowDays ?? 7} placeholder="e.g. 7" className={controlClass} />}
        </Field>
      </Section>

      <Panel title="Visibility">
        <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
          <Checkbox name="active" label="Active" hint="Visible and buyable in the store" defaultChecked={p ? p.active : true} />
          <Checkbox name="featured" label="Featured" hint="Shown in the home page picks" defaultChecked={p?.featured ?? false} />
        </div>
      </Panel>

      {/* Sticky so Save stays under the thumb on a long form. */}
      <div className="sticky bottom-0 z-1100 -mx-4 flex justify-end gap-2 border-t border-line bg-cream/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <ButtonLink to="/products" variant="secondary">
          Cancel
        </ButtonLink>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {p ? "Save changes" : "Create product"}
        </Button>
      </div>
    </form>
  );
}
