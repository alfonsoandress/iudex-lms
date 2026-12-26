import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
}

export interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
  issuedAt: number;
}

const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;

/**
 * Generates a cryptographically strong URL-safe opaque token.
 */
export function generateOpaqueToken(byteLength: number = 32): string {
  return randomBytes(byteLength).toString("base64url");
}

/**
 * Computes an unsalted SHA-256 hex digest (used for high-entropy random tokens).
 */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Computes a salted HMAC-SHA256 hex digest (used for low-entropy PII like IP or User-Agent).
 */
export function hmacSha256Hex(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value, "utf8").digest("hex");
}

/**
 * Generates an RFC 7636 PKCE verifier and S256 challenge pair.
 */
export function createPkcePair(): PkcePair {
  const codeVerifier = generateOpaqueToken(32);
  const codeChallenge = createHash("sha256")
    .update(codeVerifier, "ascii")
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

/**
 * Signs an OAuth state payload with HMAC-SHA256 so it cannot be tampered with.
 */
export function signOAuthState(payload: OAuthStatePayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(encoded, "ascii")
    .digest("base64url");
  return `${encoded}.${signature}`;
}

/**
 * Verifies signature and freshness (10-minute window) of a signed OAuth state cookie.
 */
export function verifyOAuthState(
  signedValue: string,
  secret: string,
  nowMs: number = Date.now(),
): OAuthStatePayload | null {
  const parts = signedValue.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const expectedSig = createHmac("sha256", secret)
    .update(encoded, "ascii")
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig, "ascii");
  const expectedBuf = Buffer.from(expectedSig, "ascii");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<OAuthStatePayload>;

    if (
      typeof parsed.state !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.issuedAt !== "number"
    ) {
      return null;
    }

    if (nowMs - parsed.issuedAt > OAUTH_STATE_MAX_AGE_MS || parsed.issuedAt > nowMs + 60_000) {
      return null;
    }

    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      issuedAt: parsed.issuedAt,
    };
  } catch {
    return null;
  }
}
