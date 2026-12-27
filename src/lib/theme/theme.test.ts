import { describe, expect, it } from "vitest";
import {
  computeNextThemeOverride,
  parseStoredTheme,
  resolveEffectiveTheme,
} from "./theme";

describe("theme helpers (Light/Dark + system preference)", () => {
  it("parses only valid light/dark stored overrides", () => {
    expect(parseStoredTheme("dark")).toBe("dark");
    expect(parseStoredTheme("light")).toBe("light");
    expect(parseStoredTheme("system")).toBeNull();
    expect(parseStoredTheme(null)).toBeNull();
    expect(parseStoredTheme(undefined)).toBeNull();
  });

  it("resolves effective theme from override or system fallback", () => {
    expect(resolveEffectiveTheme("dark", false)).toBe("dark");
    expect(resolveEffectiveTheme("light", true)).toBe("light");
    expect(resolveEffectiveTheme(null, true)).toBe("dark");
    expect(resolveEffectiveTheme(null, false)).toBe("light");
  });

  it("stores literal override on divergence and clears override when matching OS", () => {
    // OS is light: toggling from light pins "dark"
    expect(computeNextThemeOverride("light", false)).toBe("dark");
    // OS is light: toggling back from dark returns to system (null)
    expect(computeNextThemeOverride("dark", false)).toBeNull();
    // OS is dark: toggling from dark pins "light"
    expect(computeNextThemeOverride("dark", true)).toBe("light");
    // OS is dark: toggling back from light returns to system (null)
    expect(computeNextThemeOverride("light", true)).toBeNull();
  });
});
