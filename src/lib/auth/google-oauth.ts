const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export interface GoogleAuthUrlParams {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}

export interface GoogleExchangeParams {
  code: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}

export interface VerifiedGoogleIdentity {
  email: string;
  name: string | null;
}

/**
 * Builds the Google OAuth 2.0 authorization URL with PKCE (S256).
 */
export function buildGoogleAuthorizationUrl(params: GoogleAuthUrlParams): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/**
 * Exchanges a Google authorization code using PKCE and returns the normalized verified email.
 */
export async function exchangeGoogleCodeForIdentity(
  params: GoogleExchangeParams,
): Promise<VerifiedGoogleIdentity> {
  const fetchFn = params.fetchImpl ?? fetch;

  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    code_verifier: params.codeVerifier,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
  });

  const tokenResponse = await fetchFn(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenBody.toString(),
  });

  if (!tokenResponse.ok) {
    throw new Error(`Google token exchange failed with HTTP ${tokenResponse.status}`);
  }

  const tokenJson = (await tokenResponse.json()) as { access_token?: unknown };
  if (typeof tokenJson.access_token !== "string" || !tokenJson.access_token) {
    throw new Error("Google token response did not include an access_token");
  }

  const userinfoResponse = await fetchFn(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });

  if (!userinfoResponse.ok) {
    throw new Error(`Google userinfo fetch failed with HTTP ${userinfoResponse.status}`);
  }

  const userinfo = (await userinfoResponse.json()) as {
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
  };

  if (userinfo.email_verified !== true || typeof userinfo.email !== "string") {
    throw new Error("Google account email is missing or not verified");
  }

  const normalizedEmail = userinfo.email.trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("Google account email is empty");
  }

  return {
    email: normalizedEmail,
    name: typeof userinfo.name === "string" ? userinfo.name.trim() : null,
  };
}
