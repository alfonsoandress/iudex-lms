import { describe, expect, it } from "vitest";
import { buildEphemeralSessionCookie, SESSION_COOKIE_NAME } from "./cookies";
import {
  createPkcePair,
  hmacSha256Hex,
  signOAuthState,
  verifyOAuthState,
} from "./crypto";
import {
  buildGoogleAuthorizationUrl,
  exchangeGoogleCodeForIdentity,
} from "./google-oauth";

describe("auth crypto & PKCE", () => {
  it("generates distinct PKCE verifier and S256 challenge", () => {
    const pair = createPkcePair();
    expect(pair.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pair.codeChallenge.length).toBeGreaterThanOrEqual(40);
    expect(pair.codeChallenge).not.toBe(pair.codeVerifier);
  });

  it("signs and verifies OAuth state, rejecting tampering and expired payloads", () => {
    const secret = "s".repeat(32);
    const now = 1_700_000_000_000;
    const signed = signOAuthState(
      { state: "abc123", codeVerifier: "verifier-xyz", issuedAt: now },
      secret,
    );

    const verified = verifyOAuthState(signed, secret, now + 60_000);
    expect(verified).toEqual({
      state: "abc123",
      codeVerifier: "verifier-xyz",
      issuedAt: now,
    });

    // Tampered payload must fail verification
    expect(verifyOAuthState(`${signed}x`, secret, now + 60_000)).toBeNull();
    // Expired (> 10 minutes) must fail verification
    expect(verifyOAuthState(signed, secret, now + 11 * 60 * 1000)).toBeNull();
  });

  it("produces deterministic salted HMAC hashes for IP/UA minimization", () => {
    const h1 = hmacSha256Hex("192.0.2.1", "salt-1");
    const h2 = hmacSha256Hex("192.0.2.1", "salt-2");
    expect(h1).toHaveLength(64);
    expect(h1).not.toBe(h2);
  });
});

describe("ephemeral session cookie", () => {
  it("omits maxAge to guarantee a strictly ephemeral browser session", () => {
    const cookie = buildEphemeralSessionCookie("raw-token-value", true);
    expect(cookie.name).toBe(SESSION_COOKIE_NAME);
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.secure).toBe(true);
    expect(cookie.sameSite).toBe("lax");
    expect(cookie.maxAge).toBeUndefined();
  });
});

describe("Google OAuth client", () => {
  it("builds a valid PKCE S256 authorization URL", () => {
    const url = new URL(
      buildGoogleAuthorizationUrl({
        clientId: "client-123",
        redirectUri: "https://aula.iudex.es/api/auth/google/callback",
        state: "state-xyz",
        codeChallenge: "challenge-abc",
      }),
    );

    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("response_type")).toBe("code");
  });

  it("exchanges code and returns normalized lowercase email when verified", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const target = String(input);
      if (target.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "access-123" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          email: "  Alumno.Test@Gmail.com ",
          email_verified: true,
          name: "Alumno Test",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const identity = await exchangeGoogleCodeForIdentity({
      code: "code-1",
      codeVerifier: "verifier-1",
      clientId: "cid",
      clientSecret: "csec",
      redirectUri: "http://localhost:3000/api/auth/google/callback",
      fetchImpl: mockFetch,
    });

    expect(identity).toEqual({
      email: "alumno.test@gmail.com",
      name: "Alumno Test",
    });
  });

  it("rejects Google accounts whose email is not verified", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const target = String(input);
      if (target.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "access-123" }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({ email: "unverified@example.com", email_verified: false }),
        { status: 200 },
      );
    };

    await expect(
      exchangeGoogleCodeForIdentity({
        code: "code-1",
        codeVerifier: "verifier-1",
        clientId: "cid",
        clientSecret: "csec",
        redirectUri: "http://localhost:3000/api/auth/google/callback",
        fetchImpl: mockFetch,
      }),
    ).rejects.toThrow(/not verified/i);
  });
});
