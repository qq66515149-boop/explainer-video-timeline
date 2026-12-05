import { rangeContainsFrame, rangesOverlap } from "./frames.js";
import type { FrameRange, Segment } from "./types.js";

export interface Placement {
  /** Set when exactly one segment contains the start frame. */
  startSegmentId: string | undefined;
  /** Segments other than the start segment that the range overlaps, in layer order. */
  crossSegmentLinks: string[];
  /** More than one segment contains the start frame. */
  ambiguousStart: boolean;
}

export function placementFor(
  segments: readonly Segment[],
  range: FrameRange,
): Placement {
  const containers = segments.filter((segment) =>
    rangeContainsFrame(segment, range.start),
  );
  const startSegmentId = containers.length === 1 ? containers[0]?.id : undefined;
  const crossSegmentLinks = segments
    .filter(
      (segment) =>
        segment.id !== startSegmentId && rangesOverlap(segment, range),
    )
    .map((segment) => segment.id);

  return {
    startSegmentId,
    crossSegmentLinks,
    ambiguousStart: containers.length > 1,
  };
}
