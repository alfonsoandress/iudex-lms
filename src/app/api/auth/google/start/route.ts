import { NextResponse } from "next/server";
import { buildOAuthStateCookie } from "@/lib/auth/cookies";
import {
  createPkcePair,
  generateOpaqueToken,
  signOAuthState,
} from "@/lib/auth/crypto";
import { buildGoogleAuthorizationUrl } from "@/lib/auth/google-oauth";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";

/**
 * Initiates Google OAuth 2.0 login with PKCE (S256) and a signed anti-CSRF state cookie.
 */
export function GET() {
  const serverEnv = getServerEnv();
  const { NEXT_PUBLIC_APP_URL } = getPublicEnv();
  const isProduction = serverEnv.NODE_ENV === "production";

  const state = generateOpaqueToken(24);
  const { codeVerifier, codeChallenge } = createPkcePair();

  const signedState = signOAuthState(
    {
      state,
      codeVerifier,
      issuedAt: Date.now(),
    },
    serverEnv.AUTH_SECRET,
  );

  const redirectUri = `${NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/api/auth/google/callback`;
  const authUrl = buildGoogleAuthorizationUrl({
    clientId: serverEnv.GOOGLE_CLIENT_ID,
    redirectUri,
    state,
    codeChallenge,
  });

  const response = NextResponse.redirect(authUrl, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });

  const stateCookie = buildOAuthStateCookie(signedState, isProduction);
  response.cookies.set(stateCookie);

  return response;
}
