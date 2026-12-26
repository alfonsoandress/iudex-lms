import { describe, expect, it } from "vitest";
import {
  clampPlaybackTime,
  formatPlaybackTime,
  PLAYBACK_RATES,
  SKIP_DELTA_SECONDS,
} from "./playback-controls";

describe("playback-controls", () => {
  it("exposes pedagogical playback rates from 1x to 2x and 10s skip delta", () => {
    expect(PLAYBACK_RATES).toEqual([1, 1.25, 1.5, 2]);
    expect(SKIP_DELTA_SECONDS).toBe(10);
  });

  it("clamps backward and forward seeks within [0, duration]", () => {
    expect(clampPlaybackTime(4, -10, 120)).toBe(0);
    expect(clampPlaybackTime(115, 10, 120)).toBe(120);
    expect(clampPlaybackTime(45, 10, 120)).toBe(55);
    expect(clampPlaybackTime(45, -10, 120)).toBe(35);
    expect(clampPlaybackTime(10, 10, Number.NaN)).toBe(20);
    expect(clampPlaybackTime(-5, -10, 100)).toBe(0);
  });

  it("formats playback timestamps cleanly in MM:SS and H:MM:SS", () => {
    expect(formatPlaybackTime(0)).toBe("00:00");
    expect(formatPlaybackTime(65)).toBe("01:05");
    expect(formatPlaybackTime(3661)).toBe("1:01:01");
    expect(formatPlaybackTime(-3)).toBe("00:00");
    expect(formatPlaybackTime(Number.POSITIVE_INFINITY)).toBe("00:00");
  });
});
