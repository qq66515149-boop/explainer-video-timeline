import { isSafeFrame } from "./frames.js";
import { TimelineValidationError } from "./issues.js";
import { placementFor } from "./placement.js";
import type {
  DefineTimelineInput,
  NarrationNote,
  Segment,
  TimelineEvent,
  TimelineProject,
} from "./types.js";
import { validateTimeline } from "./validate.js";

/**
 * Build a timeline, fill event links from the absolute-frame geometry, and
 * validate. Segments are stored in start-frame order. Omitted
 * `startSegmentId`, `crossSegmentLinks`, and crossing-transition endpoints
 * are recorded from the segment layer. Explicit values that disagree with
 * the geometry are rejected.
 */
export function defineTimeline(input: DefineTimelineInput): TimelineProject {
  if (input === null || typeof input !== "object") {
    throw new TimelineValidationError([
      {
        code: "shape.invalid",
        path: "",
        message: "Timeline input must be an object.",
      },
    ]);
  }

  const record = input as unknown as Record<string, unknown>;
  const segments = Array.isArray(record.segments)
    ? record.segments.map((item) => normalizeSegment(item)).sort(compareSegments)
    : record.segments;
  const segmentList = Array.isArray(segments) ? segments : [];
  const duration = resolveDuration(record, segmentList);
  const events = Array.isArray(record.events)
    ? record.events.map((item) => normalizeEvent(item, segmentList))
    : record.events === undefined
      ? []
      : record.events;

  const project = {
    id: asString(record.id),
    title: asString(record.title),
    fps: record.fps,
    duration,
    segments,
    events,
  } as TimelineProject;

  const issues = validateTimeline(project);
  if (issues.length > 0) {
    throw new TimelineValidationError(issues);
  }
  return freezeProject(project);
}

function resolveDuration(
  record: Record<string, unknown>,
  segments: readonly Segment[],
): unknown {
  if (Object.prototype.hasOwnProperty.call(record, "duration") && record.duration !== undefined) {
    return record.duration;
  }
  const last = segments[segments.length - 1];
  if (!last || !isSafeFrame(last.end) || last.end <= 0) {
    return record.duration;
  }
  return last.end;
}

function normalizeSegment(value: unknown): Segment {
  const record = asRecord(value);
  const segment: Segment = {
    id: asString(record.id),
    sceneId: asString(record.sceneId),
    title: asString(record.title),
    start: asNumber(record.start),
    end: asNumber(record.end),
  };
  if (Object.prototype.hasOwnProperty.call(record, "narration")) {
    segment.narration = normalizeNarration(record.narration);
  }
  return segment;
}

function normalizeNarration(value: unknown): NarrationNote {
  if (value === null || typeof value !== "object") {
    return value as NarrationNote;
  }
  const record = value as Record<string, unknown>;
  const note: NarrationNote = {};
  if (record.script !== undefined) {
    note.script = asString(record.script);
  }
  if (record.eventId !== undefined) {
    note.eventId = asString(record.eventId);
  }
  return note;
}

function normalizeEvent(value: unknown, segments: readonly Segment[]): TimelineEvent {
  const record = asRecord(value);
  const start = asNumber(record.start);
  const end = asNumber(record.end);
  const placement =
    isSafeFrame(start) && isSafeFrame(end) && end > start
      ? placementFor(segments, { start, end })
      : undefined;

  const startSegmentId =
    record.startSegmentId === undefined
      ? (placement?.startSegmentId ?? "")
      : asString(record.startSegmentId);

  const crossSegmentLinks =
    record.crossSegmentLinks === undefined
      ? [...(placement?.crossSegmentLinks ?? [])]
      : Array.isArray(record.crossSegmentLinks)
        ? record.crossSegmentLinks.map((id) => asString(id))
        : record.crossSegmentLinks;

  const event: Record<string, unknown> = {
    id: asString(record.id),
    kind: record.kind,
    start,
    end,
    startSegmentId,
    crossSegmentLinks,
    payload: normalizePayload(record.kind, record.payload),
  };

  const transition = resolveTransition(record, placement);
  if (transition !== undefined) {
    event.transition = transition;
  }
  return event as unknown as TimelineEvent;
}

function resolveTransition(
  record: Record<string, unknown>,
  placement: ReturnType<typeof placementFor> | undefined,
): unknown {
  if (Object.prototype.hasOwnProperty.call(record, "transition")) {
    const value = record.transition;
    if (value === undefined) {
      return undefined;
    }
    if (value === null || typeof value !== "object") {
      return value;
    }
    const endpoint = value as Record<string, unknown>;
    return {
      fromSegmentId: endpoint.fromSegmentId,
      toSegmentId: endpoint.toSegmentId,
    };
  }
  if (record.kind !== "transition" || !placement?.startSegmentId) {
    return undefined;
  }
  const toSegmentId = placement.crossSegmentLinks[placement.crossSegmentLinks.length - 1];
  if (!toSegmentId) {
    return undefined;
  }
  return {
    fromSegmentId: placement.startSegmentId,
    toSegmentId,
  };
}

function normalizePayload(kind: unknown, payload: unknown): unknown {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return payload;
  }
  const record = payload as Record<string, unknown>;
  switch (kind) {
    case "animation":
      return { targetId: record.targetId, preset: record.preset };
    case "caption":
      return { text: record.text };
    case "audio":
      return { assetId: record.assetId, role: record.role };
    case "narration":
      return { text: record.text };
    case "transition":
      return { style: record.style };
    default:
      return payload;
  }
}

function compareSegments(a: Segment, b: Segment): number {
  const startDelta = frameOrder(a.start) - frameOrder(b.start);
  if (startDelta !== 0) {
    return startDelta;
  }
  const endDelta = frameOrder(a.end) - frameOrder(b.end);
  if (endDelta !== 0) {
    return endDelta;
  }
  return a.id.localeCompare(b.id);
}

function frameOrder(value: number): number {
  return isSafeFrame(value) ? value : Number.MAX_SAFE_INTEGER;
}

function freezeProject(project: TimelineProject): TimelineProject {
  for (const segment of project.segments) {
    if (segment.narration) {
      Object.freeze(segment.narration);
    }
    Object.freeze(segment);
  }
  for (const event of project.events) {
    Object.freeze(event.crossSegmentLinks);
    Object.freeze(event.payload);
    if ("transition" in event && event.transition) {
      Object.freeze(event.transition);
    }
    Object.freeze(event);
  }
  Object.freeze(project.segments);
  Object.freeze(project.events);
  return Object.freeze(project);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number.NaN;
}
