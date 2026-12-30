import { useState } from "react";
import { PlusIcon, XIcon } from "@lux/ui/icons";
import { Button } from "../ui/button";
import { controlClass } from "../ui/field";
import type { ProductDetail } from "../../types";

interface Row {
  /** Stable React key; the size `key` itself is editable. */
  rid: number;
  key: string;
  label: string;
  price: string;
  mrp: string;
  sku: string;
  openingStock: string;
  /** Saved sizes keep their stock; it changes only through Adjust stock. */
  stock: number | null;
}

let nextRid = 1;
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

const fromSaved = (v: ProductDetail["variants"][number]): Row => ({
  rid: nextRid++,
  key: v.variantKey,
  label: v.label,
  price: String(v.price),
  mrp: String(v.mrp),
  sku: v.sku ?? "",
  openingStock: "",
  stock: v.stock,
});

const blank = (): Row => ({ rid: nextRid++, key: "", label: "", price: "", mrp: "", sku: "", openingStock: "", stock: null });

/**
 * Sizes as rows, posted as one JSON field (`variants`) the API validates.
 * Empty = a single-size product priced by the fields above.
 */
export default function VariantEditor({ saved, error, describedBy }: { saved: ProductDetail["variants"]; error?: string; describedBy: string }) {
  const [rows, setRows] = useState<Row[]>(() => saved.toSorted((a, b) => a.sortOrder - b.sortOrder).map(fromSaved));

  const update = (rid: number, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.rid === rid ? { ...r, ...patch } : r)));

  const payload = rows.map((r) => ({
    key: r.key,
    label: r.label,
    price: Number(r.price || 0),
    mrp: Number(r.mrp || r.price || 0),
    sku: r.sku,
    openingStock: r.stock == null ? Number(r.openingStock || 0) : 0,
  }));

  return (
    <div>
      <input type="hidden" name="variants" value={JSON.stringify(payload)} />
      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li key={r.rid} className="rounded-lg border border-line bg-cream/40 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium">
                  Size {i + 1}
                  {r.stock != null ? <span className="ml-2 font-normal text-muted">· {r.stock} in stock</span> : null}
                </p>
                <Button size="icon" variant="ghost" onClick={() => setRows((prev) => prev.filter((x) => x.rid !== r.rid))} aria-label={`Remove size ${i + 1}`}>
                  <XIcon size={16} />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                <label className="col-span-2 sm:col-span-1 lg:col-span-2">
                  <span className="mb-1 block text-xs font-medium text-muted">Label</span>
                  <input
                    value={r.label}
                    onChange={(e) => update(r.rid, { label: e.target.value })}
                    onBlur={() => !r.key && r.label && update(r.rid, { key: slug(r.label) })}
                    maxLength={80}
                    placeholder="e.g. 50 g"
                    className={controlClass}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-medium text-muted">Key</span>
                  <input
                    value={r.key}
                    onChange={(e) => update(r.rid, { key: e.target.value })}
                    readOnly={r.stock != null}
                    maxLength={40}
                    placeholder="e.g. 50g"
                    className={`${controlClass} font-mono read-only:bg-cream-dark read-only:text-muted`}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-medium text-muted">SKU</span>
                  <input value={r.sku} onChange={(e) => update(r.rid, { sku: e.target.value.toUpperCase() })} maxLength={40} placeholder="e.g. LX-NC-50" className={`${controlClass} uppercase`} />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-medium text-muted">Price (₹)</span>
                  <input value={r.price} onChange={(e) => update(r.rid, { price: e.target.value })} type="number" min={0} inputMode="numeric" placeholder="e.g. 599" className={controlClass} />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-medium text-muted">MRP (₹)</span>
                  <input value={r.mrp} onChange={(e) => update(r.rid, { mrp: e.target.value })} type="number" min={0} inputMode="numeric" placeholder="e.g. 799" className={controlClass} />
                </label>
                {r.stock == null ? (
                  <label>
                    <span className="mb-1 block text-xs font-medium text-muted">Opening stock</span>
                    <input
                      value={r.openingStock}
                      onChange={(e) => update(r.rid, { openingStock: e.target.value })}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      placeholder="e.g. 20"
                      className={controlClass}
                    />
                  </label>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p id={describedBy} role="alert" className="mt-2 text-xs text-berry">
          {error}
        </p>
      ) : null}
      <Button size="sm" className="mt-3" onClick={() => setRows((prev) => [...prev, blank()])}>
        <PlusIcon size={16} />
        Add a size
      </Button>
    </div>
  );
}
