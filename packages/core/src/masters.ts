// Master config registry: every admin-managed reference list (categories,
// reasons, tax classes). One table (`masters`), one admin page, one API — a
// new list is a new entry here, not new code. Client-safe.

export type MasterKind = "category" | "tax_class" | "cancel_reason" | "return_reason";

export interface MasterFieldDef {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "image";
  required?: boolean;
  hint?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  maxLength?: number;
}

export interface MasterDef {
  kind: MasterKind;
  title: string;
  singular: string;
  description: string;
  /** Extra fields stored in the row's `data` JSON. */
  fields: MasterFieldDef[];
}

export type MasterData = Record<string, string | number>;

export interface MasterRow {
  id: number;
  kind: MasterKind;
  key: string;
  label: string;
  sortOrder: number;
  active: boolean;
  data: MasterData;
}

export const MASTERS: Record<MasterKind, MasterDef> = {
  category: {
    kind: "category",
    title: "Categories",
    singular: "category",
    description: "Shop sections. The key is used in store links, so keep it once products use it.",
    fields: [
      { name: "blurb", label: "Short description", type: "textarea", maxLength: 300, placeholder: "e.g. Night creams and serums for every skin type" },
      { name: "image", label: "Tile image", type: "image", hint: "Shown on the home page category tiles" },
    ],
  },
  tax_class: {
    kind: "tax_class",
    title: "HSN & GST rates",
    singular: "tax class",
    description: "Pick one on each product. Invoices print its HSN code and split the GST rate.",
    fields: [
      { name: "hsn", label: "HSN code", type: "text", required: true, maxLength: 8, placeholder: "e.g. 3304", hint: "4 to 8 digits" },
      { name: "gstRate", label: "GST rate (%)", type: "number", required: true, min: 0, max: 28, placeholder: "e.g. 18" },
    ],
  },
  cancel_reason: {
    kind: "cancel_reason",
    title: "Cancel reasons",
    singular: "cancel reason",
    description: "Customers pick one when cancelling an order or some of its items.",
    fields: [],
  },
  return_reason: {
    kind: "return_reason",
    title: "Return reasons",
    singular: "return reason",
    description: "Customers pick one when asking for a return or exchange.",
    fields: [],
  },
};

export const MASTER_KINDS = Object.keys(MASTERS) as MasterKind[];
export const isMasterKind = (v: string): v is MasterKind => v in MASTERS;

/** Lowercase letters, numbers and hyphens: safe in URLs and stable as a reference. */
export const MASTER_KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const dataText = (row: Pick<MasterRow, "data">, name: string) => String(row.data[name] ?? "");
export const dataNumber = (row: Pick<MasterRow, "data">, name: string) => Number(row.data[name] ?? 0);
