import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import {
  buildClearedCookie,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/cookies";
import { revokeSessionByToken } from "@/lib/auth/session-service";
import { getServerEnv } from "@/lib/env/server";

/**
 * Revokes the active study session in PostgreSQL and clears the ephemeral session cookie.
 */
export async function POST() {
  const { NODE_ENV } = getServerEnv();
  const isProduction = NODE_ENV === "production";
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    await revokeSessionByToken(getDb(), rawToken);
  }

  const response = NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );

  response.cookies.set(buildClearedCookie(SESSION_COOKIE_NAME, isProduction));
  response.cookies.set(buildClearedCookie(OAUTH_STATE_COOKIE_NAME, isProduction));

  return response;
}
