import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db/singleton";
import { buildClearedCookie, SESSION_COOKIE_NAME } from "@/lib/auth/cookies";
import { getServerEnv } from "@/lib/env/server";
import { recordSessionHeartbeat } from "@/lib/sessions/heartbeat-service";

/**
 * Records a desktop study heartbeat every 60 seconds and enforces single-session bouncer status.
 */
export async function POST() {
  const { NODE_ENV } = getServerEnv();
  const isProduction = NODE_ENV === "production";
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  const result = await recordSessionHeartbeat(getDb(), { rawToken });

  if (!result.ok) {
    const response = NextResponse.json(
      { ok: false, reason: result.reason },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(buildClearedCookie(SESSION_COOKIE_NAME, isProduction));
    return response;
  }

  return NextResponse.json(
    {
      ok: true,
      ultimoLatidoEn: result.ultimoLatidoEn.toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
