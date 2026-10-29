// Audit trail writers. Two paths, by design:
//  - auditStatement(): returns the INSERT unexecuted, to ride in the same
//    db.batch() as the change it describes (product saves, order status) — the
//    change and its record commit together or not at all.
//  - recordAudit(): fire-and-forget (pass to waitUntil) for events with no
//    paired write, e.g. sign-ins.
// Never put passwords, tokens or payment secrets in before/after.
import { db } from "./db";
import { auditLogs } from "./db/schema";

export interface AuditEntry {
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}

export function auditStatement(e: AuditEntry) {
  return db.insert(auditLogs).values({
    actor: e.actor,
    action: e.action,
    entityType: e.entityType,
    entityId: e.entityId == null ? null : String(e.entityId),
    summary: e.summary.slice(0, 500),
    before: e.before ?? null,
    after: e.after ?? null,
    ip: e.ip ?? null,
    userAgent: e.userAgent?.slice(0, 300) ?? null,
  });
}

export async function recordAudit(e: AuditEntry): Promise<void> {
  try {
    await auditStatement(e);
  } catch (err) {
    console.error(JSON.stringify({ msg: "audit write failed", action: e.action, error: String(err) }));
  }
}
