/**
 * Shared math/formatting helpers. Kept dependency-free so any system can
 * import them without pulling in Babylon.
 */

/** Formats a second count as "M:SS" for the HUD timers (e.g. 222 → "3:42"). */
export function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
