import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./auth";

/** Read & verify the current session from the request cookie (server only). */
export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token);
}

export async function getCurrentUserId(): Promise<number | null> {
  const session = await getSession();
  if (!session || session.role !== "customer") return null;
  const id = Number(session.sub);
  return Number.isFinite(id) ? id : null;
}
