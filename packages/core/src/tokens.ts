import { randomBytes, randomInt, createHash, createHmac } from "node:crypto";

// Server-only crypto helpers for OTP codes and reset tokens.

/** A 6-digit numeric one-time code (zero-padded). */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** A high-entropy URL-safe token for password-reset links. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

/** SHA-256 hex digest — used to store OTPs/tokens without keeping plaintext. */
export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Keyed hash of a signup OTP (bound to the email). A fast HMAC is enough here:
 *  codes expire in minutes and are capped at a handful of attempts. */
export function otpHash(email: string, otp: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`${email}:${otp}`).digest("hex");
}
