// Server-side session lifecycle: one auth_sessions row per signed-in device,
// short-lived access JWTs that point at it, and rotating refresh tokens.
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import { db } from "./db";
import { authSessions, refreshTokens, users } from "./db/schema";
import {
  createAccessToken,
  SESSION_MAX_AGE_MS,
  verifyAccessToken,
  type SessionPayload,
} from "./auth";
import { randomToken, sha256 } from "./tokens";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const now = () => new Date();
const REUSE_GRACE_MS = 10_000;

async function issueRefresh(sessionId: string, expiresAt: Date): Promise<string> {
  const token = randomToken();
  await db.insert(refreshTokens).values({ tokenHash: sha256(token), sessionId, expiresAt });
  return token;
}

/** Sign in: create the device session and its first token pair. */
export async function startSession(opts: {
  role: SessionPayload["role"];
  sub: string;
  name?: string;
  userId: number | null;
  userAgent: string | null;
  ip: string | null;
}): Promise<TokenPair> {
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS[opts.role]);
  await db.insert(authSessions).values({
    id,
    role: opts.role,
    userId: opts.userId,
    userAgent: opts.userAgent?.slice(0, 300) ?? null,
    ip: opts.ip,
    expiresAt,
  });
  const [accessToken, refreshToken] = await Promise.all([
    createAccessToken({ sub: opts.sub, role: opts.role, name: opts.name, sid: id }),
    issueRefresh(id, expiresAt),
  ]);
  return { accessToken, refreshToken };
}

/**
 * Exchange a refresh token for a new pair. The presented token is consumed in
 * one conditional UPDATE, so two concurrent calls can't both win. Presenting an
 * already-used token is a replay (stolen copy or a buggy client): the whole
 * session is revoked so neither party keeps access.
 */
export async function rotateRefresh(token: string): Promise<TokenPair | null> {
  const tokenHash = sha256(token);
  const [consumed] = await db
    .update(refreshTokens)
    .set({ usedAt: now() })
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.usedAt), gt(refreshTokens.expiresAt, now())))
    .returning({ sessionId: refreshTokens.sessionId });

  if (!consumed) {
    const [seen] = await db
      .select({ sessionId: refreshTokens.sessionId, usedAt: refreshTokens.usedAt })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    // A token reused within a few seconds is almost always a benign race (two
    // tabs refreshing at once); refuse it without punishing the session. Any
    // later reuse means a copy exists elsewhere: revoke the whole family.
    if (seen?.usedAt && Date.now() - seen.usedAt.getTime() > REUSE_GRACE_MS) await revokeSession(seen.sessionId);
    return null;
  }

  const [row] = await db
    .select({
      id: authSessions.id,
      role: authSessions.role,
      userId: authSessions.userId,
      expiresAt: authSessions.expiresAt,
      revokedAt: authSessions.revokedAt,
      name: users.name,
    })
    .from(authSessions)
    .leftJoin(users, eq(users.id, authSessions.userId))
    .where(eq(authSessions.id, consumed.sessionId))
    .limit(1);
  if (!row || row.revokedAt || row.expiresAt <= now()) return null;
  if (row.role === "customer" && row.name == null) return null; // account gone

  const role = row.role as SessionPayload["role"];
  const [accessToken, refreshToken] = await Promise.all([
    createAccessToken({
      sub: role === "admin" ? "admin" : String(row.userId),
      role,
      name: role === "admin" ? "Admin" : (row.name ?? undefined),
      sid: row.id,
    }),
    issueRefresh(row.id, row.expiresAt),
    db.update(authSessions).set({ lastUsedAt: now() }).where(eq(authSessions.id, row.id)),
  ]);
  return { accessToken, refreshToken };
}

/**
 * Verify an access token AND that its session is still live (and, for
 * customers, that the account still exists). One indexed lookup per request.
 */
export async function getSession(token: string | undefined): Promise<SessionPayload | null> {
  const payload = await verifyAccessToken(token);
  if (!payload) return null;
  const [row] = await db
    .select({ revokedAt: authSessions.revokedAt, expiresAt: authSessions.expiresAt, userName: users.name })
    .from(authSessions)
    .leftJoin(users, eq(users.id, authSessions.userId))
    .where(eq(authSessions.id, payload.sid))
    .limit(1);
  if (!row || row.revokedAt || row.expiresAt <= now()) return null;
  if (payload.role === "customer" && row.userName == null) return null;
  return payload;
}

export async function getCurrentUserId(token: string | undefined): Promise<number | null> {
  const session = await getSession(token);
  if (!session || session.role !== "customer") return null;
  const id = Number(session.sub);
  return Number.isFinite(id) ? id : null;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db
    .update(authSessions)
    .set({ revokedAt: now() })
    .where(and(eq(authSessions.id, sessionId), isNull(authSessions.revokedAt)));
}

/** Revoke the session a refresh token belongs to (logout with an expired access token). */
export async function revokeByRefresh(token: string): Promise<void> {
  const [row] = await db
    .select({ sessionId: refreshTokens.sessionId })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, sha256(token)))
    .limit(1);
  if (row) await revokeSession(row.sessionId);
}

/** Active (non-expired, non-revoked) sessions for a customer, newest first. */
export async function listSessions(userId: number) {
  return db
    .select({
      id: authSessions.id,
      userAgent: authSessions.userAgent,
      ip: authSessions.ip,
      createdAt: authSessions.createdAt,
      lastUsedAt: authSessions.lastUsedAt,
    })
    .from(authSessions)
    .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt), gt(authSessions.expiresAt, now())))
    .orderBy(desc(authSessions.lastUsedAt));
}

/** Revoke one of the user's sessions (must belong to them). */
export async function revokeUserSession(userId: number, sessionId: string): Promise<void> {
  await db
    .update(authSessions)
    .set({ revokedAt: now() })
    .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
}

/** "Sign out other devices". */
export async function revokeOtherSessions(userId: number, currentSessionId: string): Promise<void> {
  await db
    .update(authSessions)
    .set({ revokedAt: now() })
    .where(and(eq(authSessions.userId, userId), ne(authSessions.id, currentSessionId), isNull(authSessions.revokedAt)));
}

/** Revoke everything for a user (e.g. after a password reset). */
export async function revokeAllSessions(userId: number): Promise<void> {
  await db
    .update(authSessions)
    .set({ revokedAt: now() })
    .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
}
