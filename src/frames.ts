import type { Frame, FrameRange } from "./types.js";

const MIN_FPS = 1;
const MAX_FPS = 240;

export function isSafeFrame(value: unknown): value is Frame {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isProjectFps(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= MIN_FPS &&
    value <= MAX_FPS
  );
}

/**
 * Half-open overlap. Empty ranges overlap nothing, and ranges that only
 * touch at an endpoint do not overlap: `[0, 10)` and `[10, 20)` are disjoint.
 */
export function rangesOverlap(a: FrameRange, b: FrameRange): boolean {
  return Math.max(a.start, b.start) < Math.min(a.end, b.end);
}

/** True when `frame` is an integer inside `[start, end)`. */
export function rangeContainsFrame(range: FrameRange, frame: Frame): boolean {
  return isSafeFrame(frame) && frame >= range.start && frame < range.end;
}

/**
 * Convert an absolute frame to seconds using the project FPS.
 * Frames stay the source of truth; this is a display conversion.
 */
export function framesToSeconds(frame: Frame, fps: number): number {
  assertFrame(frame);
  assertFps(fps);
  return frame / fps;
}

/**
 * SMPTE-style `HH:MM:SS:FF` for an integer FPS.
 * Frame 30 at 30 fps is `00:00:01:00`.
 */
export function formatTimecode(frame: Frame, fps: number): string {
  assertFrame(frame);
  assertFps(fps);
  const wholeSeconds = Math.floor(frame / fps);
  const framesIntoSecond = frame % fps;
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const seconds = wholeSeconds % 60;
  const frameWidth = Math.max(2, String(fps - 1).length);
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}:${pad(framesIntoSecond, frameWidth)}`;
}

function assertFrame(frame: Frame): void {
  if (!isSafeFrame(frame)) {
    throw new RangeError("frame must be a non-negative safe integer");
  }
}

function assertFps(fps: number): void {
  if (!isProjectFps(fps)) {
    throw new RangeError(
      `fps must be an integer from ${MIN_FPS} to ${MAX_FPS}`,
    );
  }
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}
