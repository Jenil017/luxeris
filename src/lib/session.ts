import { cookies } from "next/headers";
import { and, desc, eq, gt, ne } from "drizzle-orm";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./auth";
import { db } from "./db";
import { revokedSessions, sessions, type SessionRow } from "./db/schema";

/**
 * Has this token id been revoked (logged out)? Fails open if the
 * `revoked_sessions` table doesn't exist yet (run `npm run db:push`) so auth
 * keeps working before the migration — then becomes fully enforcing after.
 */
async function isRevoked(jti: string | undefined): Promise<boolean> {
  if (!jti) return false;
  try {
    const [row] = await db
      .select({ jti: revokedSessions.jti })
      .from(revokedSessions)
      .where(eq(revokedSessions.jti, jti))
      .limit(1);
    return !!row;
  } catch (err) {
    console.warn(
      "Session revocation check skipped (run `npm run db:push`?):",
      err,
    );
    return false;
  }
}

/** Read & verify the current session from the request cookie (server only). */
export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return null;
  if (await isRevoked(session.jti as string | undefined)) return null;
  return session;
}

export async function getCurrentUserId(): Promise<number | null> {
  const session = await getSession();
  if (!session || session.role !== "customer") return null;
  const id = Number(session.sub);
  return Number.isFinite(id) ? id : null;
}

/** Add a token to the denylist so it can no longer be used (logout). */
export async function revokeSession(token: string | undefined): Promise<void> {
  if (!token) return;
  const session = await verifySession(token);
  const jti = session?.jti as string | undefined;
  if (!jti) return;
  // Keep the row only until the token would expire on its own.
  const exp = session?.exp as number | undefined;
  const expiresAt = exp
    ? new Date(exp * 1000)
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  try {
    await db
      .insert(revokedSessions)
      .values({ jti, expiresAt })
      .onConflictDoNothing();
    await db.delete(sessions).where(eq(sessions.jti, jti));
  } catch (err) {
    console.warn("Could not record session revocation:", err);
  }
}

/* ------------------------- Multi-device sessions ------------------------- */

/** Register an issued customer token in the device registry. */
export async function recordSession(opts: {
  jti: string;
  userId: number;
  userAgent: string | null;
  ip: string | null;
  expiresAt: Date;
}): Promise<void> {
  try {
    await db.insert(sessions).values(opts).onConflictDoNothing();
  } catch (err) {
    console.warn("Could not record session (run `npm run db:push`?):", err);
  }
}

/** Active (non-expired) sessions for a user, newest first. */
export async function listSessions(userId: number): Promise<SessionRow[]> {
  try {
    return await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.createdAt));
  } catch {
    return [];
  }
}

/** Revoke one of the user's sessions (must belong to them). */
export async function revokeSessionJti(
  userId: number,
  jti: string,
): Promise<void> {
  const [row] = await db
    .select({ expiresAt: sessions.expiresAt })
    .from(sessions)
    .where(and(eq(sessions.jti, jti), eq(sessions.userId, userId)))
    .limit(1);
  if (!row) return;
  await db
    .insert(revokedSessions)
    .values({ jti, expiresAt: row.expiresAt })
    .onConflictDoNothing();
  await db.delete(sessions).where(eq(sessions.jti, jti));
}

/** Revoke every session for a user except the current one ("sign out others"). */
export async function revokeOtherSessions(
  userId: number,
  currentJti: string,
): Promise<void> {
  const others = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.jti, currentJti)));
  if (others.length) {
    await db
      .insert(revokedSessions)
      .values(others.map((r) => ({ jti: r.jti, expiresAt: r.expiresAt })))
      .onConflictDoNothing();
    await db
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.jti, currentJti)));
  }
}

/** Revoke all of a user's sessions (e.g. after a password reset). */
export async function revokeAllSessions(userId: number): Promise<void> {
  const rows = await db
    .select()
    .from(sessions)
    .where(eq(sessions.userId, userId));
  if (rows.length) {
    await db
      .insert(revokedSessions)
      .values(rows.map((r) => ({ jti: r.jti, expiresAt: r.expiresAt })))
      .onConflictDoNothing();
  }
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
