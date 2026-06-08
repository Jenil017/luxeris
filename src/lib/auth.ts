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

export async function createSession(
  payload: SessionPayload,
  jti: string,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti) // unique id so the token can be revoked / listed as a device
    .setIssuedAt()
    .setExpirationTime("30d")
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
  maxAge: 60 * 60 * 24 * 30, // 30 days
};
