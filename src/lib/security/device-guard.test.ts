import { describe, expect, it } from "vitest";
import { classifyDeviceFromHeaders } from "./device-guard";

describe("classifyDeviceFromHeaders (Desktop-Only policy)", () => {
  it("allows standard desktop browsers on macOS, Windows, and Linux", () => {
    const macChrome = classifyDeviceFromHeaders({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      secChUaMobile: "?0",
      secChUaPlatform: '"macOS"',
    });
    expect(macChrome).toEqual({
      allowed: true,
      deviceClass: "desktop",
      reason: "desktop_allowed",
    });

    const winFirefox = classifyDeviceFromHeaders({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
    });
    expect(winFirefox.allowed).toBe(true);
  });

  it("blocks iPhone, Android mobile, and iPad/tablet User-Agents", () => {
    const iphone = classifyDeviceFromHeaders({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    });
    expect(iphone.allowed).toBe(false);
    expect(iphone.deviceClass).toBe("mobile");

    const ipad = classifyDeviceFromHeaders({
      userAgent:
        "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
    });
    expect(ipad.allowed).toBe(false);
    expect(ipad.deviceClass).toBe("tablet");

    const androidTablet = classifyDeviceFromHeaders({
      userAgent:
        "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    });
    expect(androidTablet.allowed).toBe(false);
    expect(androidTablet.deviceClass).toBe("tablet");
  });

  it("blocks mobile browsers spoofing a desktop User-Agent when Client Hints reveal mobile", () => {
    const spoofed = classifyDeviceFromHeaders({
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      secChUaMobile: "?1",
      secChUaPlatform: '"Android"',
    });
    expect(spoofed.allowed).toBe(false);
    expect(spoofed.reason).toBe("client_hint_mobile");
  });
});
