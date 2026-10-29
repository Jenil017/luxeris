/** Validate a same-origin redirect target. Rejects //evil.com, /\evil.com, javascript: etc. */
export function safeNext(value: string): string {
  if (!/^\/(?!\/)/.test(value)) return "";
  // eslint-disable-next-line no-control-regex -- rejecting control chars is the point
  if (/[\\\x00-\x1f]/.test(value)) return "";
  return value;
}
