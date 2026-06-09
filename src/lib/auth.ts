import { SignJWT, jwtVerify } from "jose";

// Edge + Node safe (jose only — no next/headers here, so middleware can import it).
export const SESSION_COOKIE = "luxe_session";

export interface SessionPayload {
  sub: string; // "admin" or the customer user id
  role: "admin" | "customer";
  name?: string;
  [key: string]: unknown;
}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set. Add it to .env.local");
  return new TextEncoder().encode(s);
}

// Session lifetimes by role. Admin sessions are deliberately short — an admin
// cookie is high-value, so a captured one should expire in hours, not weeks.
// Customer sessions stay long-lived for convenience.
export const SESSION_TTL = {
  admin: { jwt: "12h", maxAge: 60 * 60 * 12 },
  customer: { jwt: "30d", maxAge: 60 * 60 * 24 * 30 },
} as const;

export async function createSession(
  payload: SessionPayload,
  jti: string,
  ttl: string = SESSION_TTL.customer.jwt,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti) // unique id so the token can be revoked / listed as a device
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(secret());
}

export async function verifySession(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_TTL.customer.maxAge, // overridden per-role in setSession()
};
