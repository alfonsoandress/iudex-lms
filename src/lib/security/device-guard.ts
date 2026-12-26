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
 * Classifies whether a request originates from a desktop browser using both
 * User-Agent and Client Hints (which catch mobile "Desktop site" spoofing).
 */
export function classifyDeviceFromHeaders(
  input: DeviceCheckInput,
): DeviceCheckResult {
  const secMobile = input.secChUaMobile?.trim();
  if (secMobile === "?1") {
    return {
      allowed: false,
      deviceClass: "mobile",
      reason: "client_hint_mobile",
    };
  }

  const secPlatform = input.secChUaPlatform?.replace(/"/g, "").trim().toLowerCase();
  if (secPlatform === "android" || secPlatform === "ios") {
    return {
      allowed: false,
      deviceClass: TABLET_UA_RE.test(input.userAgent ?? "") ? "tablet" : "mobile",
      reason: "client_hint_mobile_platform",
    };
  }

  const ua = input.userAgent ?? "";
  if (TABLET_UA_RE.test(ua)) {
    return {
      allowed: false,
      deviceClass: "tablet",
      reason: "user_agent_tablet",
    };
  }

  if (MOBILE_UA_RE.test(ua)) {
    return {
      allowed: false,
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
