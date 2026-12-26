import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/singleton";
import {
  buildClearedCookie,
  buildEphemeralSessionCookie,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/cookies";
import { hmacSha256Hex, verifyOAuthState } from "@/lib/auth/crypto";
import { exchangeGoogleCodeForIdentity } from "@/lib/auth/google-oauth";
import { authorizeWhitelistedLogin } from "@/lib/auth/whitelist-service";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";

function safeStateMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function extractClientIp(request: NextRequest): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) {
    return cfIp.trim();
  }
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "unknown";
}

function redirectToAuthError(baseUrl: string, isProduction: boolean): NextResponse {
  const response = NextResponse.redirect(`${baseUrl}/auth-error`, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
  response.cookies.set(buildClearedCookie(OAUTH_STATE_COOKIE_NAME, isProduction));
  response.cookies.set(buildClearedCookie(SESSION_COOKIE_NAME, isProduction));
  return response;
}

/**
 * Processes Google OAuth 2.0 callback with PKCE verification and strict PostgreSQL whitelist check.
 */
export async function GET(request: NextRequest) {
  const serverEnv = getServerEnv();
  const { NEXT_PUBLIC_APP_URL } = getPublicEnv();
  const baseUrl = NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const isProduction = serverEnv.NODE_ENV === "production";

  const code = request.nextUrl.searchParams.get("code");
  const stateParam = request.nextUrl.searchParams.get("state");
  const cookieStore = await cookies();
  const signedState = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !stateParam || !signedState) {
    return redirectToAuthError(baseUrl, isProduction);
  }

  const parsedState = verifyOAuthState(signedState, serverEnv.AUTH_SECRET);
  if (!parsedState || !safeStateMatch(parsedState.state, stateParam)) {
    return redirectToAuthError(baseUrl, isProduction);
  }

  try {
    const identity = await exchangeGoogleCodeForIdentity({
      code,
      codeVerifier: parsedState.codeVerifier,
      clientId: serverEnv.GOOGLE_CLIENT_ID,
      clientSecret: serverEnv.GOOGLE_CLIENT_SECRET,
      redirectUri: `${baseUrl}/api/auth/google/callback`,
    });

    const ipHash = hmacSha256Hex(
      extractClientIp(request),
      serverEnv.SECURITY_HASH_SALT,
    );
    const uaHash = hmacSha256Hex(
      request.headers.get("user-agent") ?? "unknown",
      serverEnv.SECURITY_HASH_SALT,
    );

    const result = await authorizeWhitelistedLogin(getDb(), {
      email: identity.email,
      displayName: identity.name,
      ipHash,
      uaHash,
    });

    if (!result.authorized) {
      return redirectToAuthError(baseUrl, isProduction);
    }

    const response = NextResponse.redirect(`${baseUrl}${result.destination}`, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set(buildClearedCookie(OAUTH_STATE_COOKIE_NAME, isProduction));
    response.cookies.set(buildEphemeralSessionCookie(result.rawToken, isProduction));
    return response;
  } catch {
    return redirectToAuthError(baseUrl, isProduction);
  }
}
