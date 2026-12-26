export const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;

export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export const SKIP_DELTA_SECONDS = 10;

/**
 * Clamps a target seek time into the valid [0, duration] range.
 * When duration is unknown or non-finite, prevents negative timestamps.
 */
export function clampPlaybackTime(
  currentTime: number,
  deltaSeconds: number,
  duration: number,
): number {
  const base = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const next = base + deltaSeconds;
  if (next <= 0) {
    return 0;
  }
  if (Number.isFinite(duration) && duration > 0) {
    return Math.min(next, duration);
  }
  return next;
}

/**
 * Formats seconds into MM:SS or H:MM:SS for accessible video timestamps.
 */
export function formatPlaybackTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "00:00";
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}
