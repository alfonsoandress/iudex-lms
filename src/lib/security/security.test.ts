import { describe, expect, it } from "vitest";
import { redactSensitiveMetadata } from "./audit-service";
import { buildSecurityHeaders } from "./http-headers";
import { isTrustedMutationOrigin } from "./origin-guard";
import { SlidingWindowRateLimiter } from "./rate-limit";

describe("HTTP security headers", () => {
  it("enforces CSP frame-ancestors none, nosniff, and HSTS in production", () => {
    const prodHeaders = buildSecurityHeaders(true);
    const byKey = new Map(prodHeaders.map((h) => [h.key, h.value]));

    expect(byKey.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("Strict-Transport-Security")).toContain("max-age=");

    const devHeaders = buildSecurityHeaders(false);
    expect(devHeaders.some((h) => h.key === "Strict-Transport-Security")).toBe(false);
  });
});

describe("isTrustedMutationOrigin", () => {
  it("accepts exact origin match and rejects cross-site or missing origins", () => {
    expect(
      isTrustedMutationOrigin({
        originHeader: "https://aula.iudex.es",
        allowedAppUrl: "https://aula.iudex.es/aula",
      }),
    ).toBe(true);

    expect(
      isTrustedMutationOrigin({
        originHeader: "https://evil.example.com",
        allowedAppUrl: "https://aula.iudex.es",
      }),
    ).toBe(false);

    expect(
      isTrustedMutationOrigin({
        originHeader: null,
        allowedAppUrl: "https://aula.iudex.es",
      }),
    ).toBe(false);
  });
});

describe("SlidingWindowRateLimiter", () => {
  it("blocks requests over threshold and resets after the window passes", () => {
    const limiter = new SlidingWindowRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxKeys: 2,
    });

    const t0 = 1_000_000;
    expect(limiter.check("user-1", t0).allowed).toBe(true);
    expect(limiter.check("user-1", t0 + 1000).allowed).toBe(true);

    const blocked = limiter.check("user-1", t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After the 60s window expires, requests are allowed again.
    expect(limiter.check("user-1", t0 + 61_000).allowed).toBe(true);
  });
});

describe("redactSensitiveMetadata", () => {
  it("redacts tokens, secrets, passwords, and raw IP keys", () => {
    const redacted = redactSensitiveMetadata({
      reason: "whitelist_denied",
      accessToken: "secret-value",
      rawIp: "198.51.100.1",
      nested: { cookie: "abc", safeCount: 3 },
    });

    expect(redacted).toEqual({
      reason: "whitelist_denied",
      accessToken: "[REDACTED]",
      rawIp: "[REDACTED]",
      nested: { cookie: "[REDACTED]", safeCount: 3 },
    });
  });
});
