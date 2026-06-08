import { randomBytes, randomInt, createHash } from "node:crypto";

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
