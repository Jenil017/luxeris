// Admin configuration: store settings and master lists (MASTERS registry).
import { Hono } from "hono";
import { z } from "zod";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@lux/core/db";
import { masters } from "@lux/core/db/schema";
import { auditStatement } from "@lux/core/audit";
import { clearMasterCache, getStore, listMasters, saveStoreStatement } from "@lux/core/settings";
import { INDIAN_STATES, type StoreSettings } from "@lux/core/store";
import { isMasterKind, MASTER_KEY_RE, MASTERS, type MasterData, type MasterDef } from "@lux/core/masters";
import { actorMeta, fieldErrors, readJson, requireRole, type AppEnv } from "../lib";

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);
const optionalEmail = z.union([z.literal(""), z.string().trim().email("Enter a valid email")]);
const money = z.coerce.number().int("Whole rupees only").min(0, "Can't be negative").max(1_000_000, "That's too high");
const count = (max: number) => z.coerce.number().int("Whole numbers only").min(0, "Can't be negative").max(max, `At most ${max}`);

const settingsSchema = z
  .object({
    legalName: text(120).min(2, "Enter the business name"),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === "" || GSTIN_RE.test(v), "Enter a valid 15-character GSTIN, or leave it empty"),
    address: text(300),
    city: text(80).min(2, "Enter the city"),
    state: z.string().refine((v) => v in INDIAN_STATES, "Pick a state"),
    pincode: z.string().trim().refine((v) => v === "" || /^\d{6}$/.test(v), "6 digits"),
    email: optionalEmail,
    whatsapp: z
      .string()
      .trim()
      .transform((v) => v.replace(/\D/g, ""))
      .refine((v) => v === "" || /^91[6-9]\d{9}$/.test(v), "Indian mobile with 91 in front, e.g. 919876543210"),
    grievanceName: text(80),
    grievanceEmail: optionalEmail,
    grievancePhone: text(20),
    shippingFee: money,
    freeShipThreshold: money,
    codEnabled: z.boolean(),
    codMaxAmount: money,
    codRtoBlockAfter: count(20),
    lowStockAt: count(10_000),
    criticalStockAt: count(10_000),
    invoicePrefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{1,6}$/, "1 to 6 letters or numbers"),
  })
  .refine((s) => s.criticalStockAt <= s.lowStockAt, { path: ["criticalStockAt"], message: "Must be at or below the low-stock level" }) satisfies z.ZodType<StoreSettings>;

/** A row's `data` validated against its master's field definitions. */
function parseMasterData(def: MasterDef, raw: unknown): { data: MasterData } | { errors: Record<string, string> } {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const data: MasterData = {};
  const errors: Record<string, string> = {};
  for (const f of def.fields) {
    const v = input[f.name];
    const key = `data.${f.name}`;
    if (f.type === "number") {
      const n = Number(v);
      if (v === "" || v == null || !Number.isFinite(n)) {
        if (f.required) errors[key] = "Enter a number";
        continue;
      }
      if (f.min != null && n < f.min) errors[key] = `At least ${f.min}`;
      else if (f.max != null && n > f.max) errors[key] = `At most ${f.max}`;
      else data[f.name] = n;
      continue;
    }
    const s = String(v ?? "").trim();
    if (!s) {
      if (f.required) errors[key] = "Required";
      continue;
    }
    if (f.maxLength && s.length > f.maxLength) errors[key] = `Keep it under ${f.maxLength} characters`;
    else if (f.name === "hsn" && !/^\d{4,8}$/.test(s)) errors[key] = "4 to 8 digits";
    else if (f.type === "image" && !/^(https:\/\/|\/)/.test(s)) errors[key] = "Upload an image";
    else data[f.name] = s;
  }
  return Object.keys(errors).length ? { errors } : { data };
}

const masterSchema = z.object({
  id: z.number().int().positive().optional(),
  key: z.string().trim().toLowerCase().max(60, "Keep it under 60 characters").regex(MASTER_KEY_RE, "Lowercase letters, numbers and hyphens"),
  label: text(80).min(1, "Enter a name"),
  sortOrder: z.coerce.number().int().min(0).max(9999),
  active: z.boolean(),
  data: z.unknown(),
});

export const config = new Hono<AppEnv>()
  .use(requireRole("admin"))

  .get("/settings", async (c) => c.json({ settings: await getStore() }))

  .post("/settings", async (c) => {
    const parsed = settingsSchema.safeParse(await readJson(c.req.raw));
    if (!parsed.success) return c.json({ error: "Please fix the highlighted fields.", errors: fieldErrors(parsed.error) }, 400);
    const before = await getStore();
    const after = parsed.data;
    await db.batch([
      saveStoreStatement(after),
      auditStatement({
        ...actorMeta(c),
        action: "settings_update",
        entityType: "settings",
        entityId: 1,
        summary: "Store settings updated",
        before,
        after,
      }),
    ]);
    return c.json({ settings: after });
  })

  .get("/masters/:kind", async (c) => {
    const kind = c.req.param("kind");
    if (!isMasterKind(kind)) return c.json({ error: "We couldn't find this list." }, 404);
    return c.json({ rows: await listMasters(kind) });
  })

  // Create (no id) or update (with id). Keys are unique per list.
  .post("/masters/:kind", async (c) => {
    const kind = c.req.param("kind");
    if (!isMasterKind(kind)) return c.json({ error: "We couldn't find this list." }, 404);
    const def = MASTERS[kind];
    const parsed = masterSchema.safeParse(await readJson(c.req.raw));
    const extra = parseMasterData(def, parsed.success ? parsed.data.data : undefined);
    const errors = { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...("errors" in extra ? extra.errors : {}) };
    if (!parsed.success || "errors" in extra) {
      return c.json({ error: "Please fix the highlighted fields.", errors }, 400);
    }
    const { id, key, label, sortOrder, active } = parsed.data;

    const [clash] = await db
      .select({ id: masters.id })
      .from(masters)
      .where(and(eq(masters.kind, kind), eq(masters.key, key), id ? ne(masters.id, id) : undefined))
      .limit(1);
    if (clash) return c.json({ error: "Please fix the highlighted fields.", errors: { key: `Another ${def.singular} already uses this key` } }, 400);

    const values = { key, label, sortOrder, active, data: extra.data, updatedAt: new Date() };
    let rowId = id;
    if (id) {
      const [existing] = await db.select().from(masters).where(and(eq(masters.id, id), eq(masters.kind, kind))).limit(1);
      if (!existing) return c.json({ error: `We couldn't find this ${def.singular}. Reload and try again.` }, 404);
      await db.batch([
        db.update(masters).set(values).where(eq(masters.id, id)),
        auditStatement({ ...actorMeta(c), action: "master_update", entityType: kind, entityId: id, summary: `${def.title}: updated “${label}”`, before: existing, after: values }),
      ]);
    } else {
      const [row] = await db.insert(masters).values({ kind, ...values }).returning({ id: masters.id });
      rowId = row!.id;
      await auditStatement({ ...actorMeta(c), action: "master_create", entityType: kind, entityId: rowId, summary: `${def.title}: added “${label}”`, after: values });
    }
    clearMasterCache(kind);
    return c.json({ ok: true, id: rowId });
  });
