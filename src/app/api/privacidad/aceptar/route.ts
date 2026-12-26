import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { SESSION_COOKIE_NAME } from "@/lib/auth/cookies";
import { hmacSha256Hex } from "@/lib/auth/crypto";
import { verifyActiveSession } from "@/lib/auth/session-service";
import { getServerEnv } from "@/lib/env/server";
import { acceptPrivacyPolicy } from "@/lib/privacy/rgpd-service";

const acceptBodySchema = z.object({
  accepted: z.literal(true),
});

function extractClientIp(request: NextRequest): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return "unknown";
}

/**
 * Persists explicit RGPD consent for the currently authenticated user.
 */
export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifyActiveSession(getDb(), rawToken);

  if (session.status !== "valid") {
    return NextResponse.json(
      { error: "unauthorized", status: session.status },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = acceptBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "explicit_consent_required" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { SECURITY_HASH_SALT } = getServerEnv();
  const ipHash = hmacSha256Hex(extractClientIp(request), SECURITY_HASH_SALT);
  const uaHash = hmacSha256Hex(
    request.headers.get("user-agent") ?? "unknown",
    SECURITY_HASH_SALT,
  );

  const result = await acceptPrivacyPolicy(getDb(), {
    perfilId: session.perfil.id,
    ipHash,
    uaHash,
  });

  return NextResponse.json(
    { ok: true, version: result.version },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
