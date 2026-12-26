export const SESSION_COOKIE_NAME = "iudex_session";
export const OAUTH_STATE_COOKIE_NAME = "iudex_oauth_state";

export interface CookieOptions {
  name: string;
  value: string;
  httpOnly: boolean;
  sameSite: "lax" | "strict";
  secure: boolean;
  path: string;
  maxAge?: number;
}

/**
 * Builds a strictly ephemeral browser session cookie (no Max-Age or Expires)
 * so the session disappears when the browser closes to prevent account sharing.
 */
export function buildEphemeralSessionCookie(
  rawToken: string,
  isProduction: boolean,
): CookieOptions {
  return {
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
  };
}

/**
 * Builds a short-lived signed OAuth state cookie (10 minutes).
 */
export function buildOAuthStateCookie(
  signedState: string,
  isProduction: boolean,
): CookieOptions {
  return {
    name: OAUTH_STATE_COOKIE_NAME,
    value: signedState,
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 600,
  };
}

/**
 * Clears a cookie immediately on logout or rejected authentication.
 */
export function buildClearedCookie(
  name: string,
  isProduction: boolean,
): CookieOptions {
  return {
    name,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 0,
  };
}
