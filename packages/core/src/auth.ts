import { SignJWT, jwtVerify } from "jose";

// Runtime-agnostic (jose only): the API worker mints/verifies access tokens.

export interface SessionPayload {
  sub: string; // "admin" or the customer user id
  role: "admin" | "customer";
  name?: string;
  sid: string; // auth_sessions.id — re-checked on every request
  [key: string]: unknown;
}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(s);
}

// Access tokens are short-lived; the refresh token (rotated on use) keeps the
// session alive up to an absolute cap per role. Admin is deliberately short —
// a captured admin session should die within hours, not weeks.
export const ACCESS_TTL = "15m";
export const SESSION_MAX_AGE_MS = {
  admin: 12 * 60 * 60 * 1000,
  customer: 30 * 24 * 60 * 60 * 1000,
} as const;

export async function createAccessToken(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(ACCESS_TTL)
    .sign(secret());
}

export async function verifyAccessToken(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (typeof payload.sid !== "string" || typeof payload.sub !== "string") return null;
    if (payload.role !== "admin" && payload.role !== "customer") return null;
    return payload as SessionPayload;
  } catch {
    return null;
  }
}
