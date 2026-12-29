export type DeviceClass = "desktop" | "mobile" | "tablet";

export interface DeviceCheckInput {
  userAgent: string | null | undefined;
  secChUaMobile?: string | null;
  secChUaPlatform?: string | null;
}

export interface DeviceCheckResult {
  allowed: boolean;
  deviceClass: DeviceClass;
  reason: string;
}

const TABLET_UA_RE = /ipad|tablet|playbook|silk|(android(?!.*mobi))/i;
const MOBILE_UA_RE =
  /mobi|iphone|ipod|windows phone|blackberry|bb10|opera mini|iemobile/i;

/**
 * Classifies the form factor of an incoming request using User-Agent and
 * Client Hints. All form factors (desktop, mobile, tablet) are allowed
 * across the responsive student and teacher portals.
 */
export function classifyDeviceFromHeaders(
  input: DeviceCheckInput,
): DeviceCheckResult {
  const secMobile = input.secChUaMobile?.trim();
  if (secMobile === "?1") {
    return {
      allowed: true,
      deviceClass: "mobile",
      reason: "client_hint_mobile",
    };
  }

  const secPlatform = input.secChUaPlatform?.replace(/"/g, "").trim().toLowerCase();
  if (secPlatform === "android" || secPlatform === "ios") {
    return {
      allowed: true,
      deviceClass: TABLET_UA_RE.test(input.userAgent ?? "") ? "tablet" : "mobile",
      reason: "client_hint_mobile_platform",
    };
  }

  const ua = input.userAgent ?? "";
  if (TABLET_UA_RE.test(ua)) {
    return {
      allowed: true,
      deviceClass: "tablet",
      reason: "user_agent_tablet",
    };
  }

  if (MOBILE_UA_RE.test(ua)) {
    return {
      allowed: true,
      deviceClass: "mobile",
      reason: "user_agent_mobile",
    };
  }

  return {
    allowed: true,
    deviceClass: "desktop",
    reason: "desktop_allowed",
  };
}
