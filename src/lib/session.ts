import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./auth";
import { db } from "./db";
import { revokedSessions } from "./db/schema";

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
  } catch (err) {
    console.warn("Could not record session revocation:", err);
  }
}
