import { isProjectFps, isSafeFrame } from "./frames.js";
import { TimelineValidationError } from "./issues.js";
import { placementFor } from "./placement.js";
import type {
  AnimationPreset,
  AudioRole,
  IssueCode,
  Segment,
  TimelineEvent,
  TimelineIssue,
  TimelineProject,
  TransitionStyle,
} from "./types.js";

const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const ASSET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const EVENT_KINDS = [
  "animation",
  "caption",
  "audio",
  "narration",
  "transition",
] as const;

const ANIMATION_PRESETS: readonly AnimationPreset[] = ["fade", "rise", "count-up"];
const AUDIO_ROLES: readonly AudioRole[] = ["bed", "sfx", "voice"];
const TRANSITION_STYLES: readonly TransitionStyle[] = ["cut", "fade", "wipe"];

const CAPTION_MAX = 280;
const NARRATION_MAX = 2_000;
const TITLE_MAX = 120;

/**
 * Check a finished timeline. Does not fill or reorder anything.
 * Segment order is the structural order: each next block must start where
 * the previous one ends, the first must start at 0, and the last must end
 * at `duration`.
 */
export function validateTimeline(project: TimelineProject): TimelineIssue[] {
  return collectIssues(project);
}

/** Throw {@link TimelineValidationError} when `project` has any issue. */
export function assertTimeline(project: TimelineProject): void {
  const issues = collectIssues(project);
  if (issues.length > 0) {
    throw new TimelineValidationError(issues);
  }
}

function collectIssues(project: TimelineProject): TimelineIssue[] {
  if (project === null || typeof project !== "object") {
    return [
      issue(
        "shape.invalid",
        "",
        "Timeline must be an object with fps, duration, segments, and events.",
      ),
    ];
  }

  const issues: TimelineIssue[] = [];
  const record = project as Partial<TimelineProject>;

  checkIdentity(record, issues);
  const duration = checkDuration(record, issues);
  const segments = checkSegments(record, duration, issues);
  const structureOk = segments !== undefined && !hasStructuralIssue(issues);
  const events = checkEvents(record, duration, segments, structureOk, issues);
  if (segments && events) {
    checkNarration(segments, events, issues);
  }
  return issues;
}

function checkIdentity(
  project: Partial<TimelineProject>,
  issues: TimelineIssue[],
): void {
  if (!isId(project.id)) {
    issues.push(
      issue(
        "id.invalid",
        "/id",
        "Project id must start with a letter and use only letters, digits, '_' or '-'.",
      ),
    );
  }
  if (!isTitle(project.title)) {
    issues.push(
      issue(
        "title.invalid",
        "/title",
        `Project title must be a non-empty string up to ${TITLE_MAX} characters.`,
      ),
    );
  }
  if (!isProjectFps(project.fps)) {
    issues.push(
      issue(
        "fps.invalid",
        "/fps",
        "FPS must be an integer from 1 to 240. Frames are discrete, so store the integer rate the timeline steps at.",
      ),
    );
  }
}

function checkDuration(
  project: Partial<TimelineProject>,
  issues: TimelineIssue[],
): number | undefined {
  if (!isSafeFrame(project.duration) || project.duration <= 0) {
    issues.push(
      issue(
        "duration.invalid",
        "/duration",
        "Duration must be a positive integer frame. The project covers [0, duration).",
      ),
    );
    return undefined;
  }
  return project.duration;
}

function checkSegments(
  project: Partial<TimelineProject>,
  duration: number | undefined,
  issues: TimelineIssue[],
): readonly Segment[] | undefined {
  if (!Array.isArray(project.segments)) {
    issues.push(
      issue("shape.invalid", "/segments", "Segments must be an array."),
    );
    return undefined;
  }
  if (project.segments.length === 0) {
    issues.push(
      issue(
        "segments.empty",
        "/segments",
        "The scene/segment layer must contain at least one block covering [0, duration).",
      ),
    );
    return project.segments;
  }

  const segments = project.segments;
  let rangesOk = true;
  const segmentIds = new Map<string, number>();
  const sceneIds = new Map<string, number>();

  segments.forEach((segment, index) => {
    const path = `/segments/${index}`;
    if (segment === null || typeof segment !== "object") {
      rangesOk = false;
      issues.push(issue("shape.invalid", path, "Segment must be an object."));
      return;
    }

    if (!isId(segment.id)) {
      issues.push(
        issue(
          "id.invalid",
          `${path}/id`,
          "Segment id (SG) must start with a letter and use only letters, digits, '_' or '-'.",
        ),
      );
    } else {
      rememberId(segmentIds, segment.id, index, `${path}/id`, "Segment id", issues);
    }

    if (!isId(segment.sceneId)) {
      issues.push(
        issue(
          "id.invalid",
          `${path}/sceneId`,
          "Scene id (SC) must start with a letter and use only letters, digits, '_' or '-'.",
        ),
      );
    } else {
      rememberId(
        sceneIds,
        segment.sceneId,
        index,
        `${path}/sceneId`,
        "Scene id",
        issues,
      );
    }

    if (!isTitle(segment.title)) {
      issues.push(
        issue(
          "title.invalid",
          `${path}/title`,
          `Segment title must be a non-empty string up to ${TITLE_MAX} characters.`,
        ),
      );
    }

    if (!isSafeFrame(segment.start)) {
      rangesOk = false;
      issues.push(
        issue(
          "frame.invalid",
          `${path}/start`,
          "Segment start must be a non-negative integer frame.",
        ),
      );
    }
    if (!isSafeFrame(segment.end)) {
      rangesOk = false;
      issues.push(
        issue(
          "frame.invalid",
          `${path}/end`,
          "Segment end must be a non-negative integer frame.",
        ),
      );
    }
    if (isSafeFrame(segment.start) && isSafeFrame(segment.end) && segment.end <= segment.start) {
      rangesOk = false;
      issues.push(
        issue(
          "range.order",
          `${path}/end`,
          `Segment ${label(segment)} has an empty range [${segment.start}, ${segment.end}). End must be greater than start.`,
        ),
      );
    }
    if (
      duration !== undefined &&
      isSafeFrame(segment.start) &&
      segment.start >= duration
    ) {
      rangesOk = false;
      issues.push(
        issue(
          "range.out_of_bounds",
          `${path}/start`,
          `Segment ${label(segment)} starts at ${segment.start}, outside [0, ${duration}).`,
        ),
      );
    }
  });

  if (rangesOk && duration !== undefined) {
    checkPartition(segments, duration, issues);
  }
  return segments;
}

function checkPartition(
  segments: readonly Segment[],
  duration: number,
  issues: TimelineIssue[],
): void {
  const first = segments[0];
  if (!first) {
    return;
  }
  if (first.start > 0) {
    issues.push(
      issue(
        "segments.gap",
        "/segments/0/start",
        `Gap [0, ${first.start}) before ${label(first)}. The structural layer must cover every frame.`,
      ),
    );
  }

  for (let index = 1; index < segments.length; index += 1) {
    const previous = segments[index - 1];
    const current = segments[index];
    if (!previous || !current) {
      continue;
    }
    if (current.start < previous.end) {
      const overlapEnd = Math.min(previous.end, current.end);
      issues.push(
        issue(
          "segments.overlap",
          `/segments/${index}/start`,
          `${label(previous)} and ${label(current)} overlap on [${current.start}, ${overlapEnd}). Scenes and segments share one non-overlapping layer.`,
        ),
      );
    } else if (current.start > previous.end) {
      issues.push(
        issue(
          "segments.gap",
          `/segments/${index}/start`,
          `Gap [${previous.end}, ${current.start}) between ${label(previous)} and ${label(current)}.`,
        ),
      );
    }
  }

  const last = segments[segments.length - 1];
  if (!last) {
    return;
  }
  if (last.end < duration) {
    issues.push(
      issue(
        "segments.coverage",
        `/segments/${segments.length - 1}/end`,
        `Gap [${last.end}, ${duration}) after ${label(last)}. Segments end at ${last.end} but the project duration is ${duration}.`,
      ),
    );
  } else if (last.end > duration) {
    issues.push(
      issue(
        "segments.coverage",
        `/segments/${segments.length - 1}/end`,
        `${label(last)} ends at ${last.end}, past the project duration ${duration}.`,
      ),
    );
  }
}

function checkEvents(
  project: Partial<TimelineProject>,
  duration: number | undefined,
  segments: readonly Segment[] | undefined,
  structureOk: boolean,
  issues: TimelineIssue[],
): readonly TimelineEvent[] | undefined {
  if (project.events === undefined) {
    issues.push(issue("shape.invalid", "/events", "Events must be an array."));
    return undefined;
  }
  if (!Array.isArray(project.events)) {
    issues.push(issue("shape.invalid", "/events", "Events must be an array."));
    return undefined;
  }

  const events = project.events;
  const eventIds = new Map<string, number>();
  const knownSegments = new Set(
    (segments ?? []).flatMap((segment) => (isId(segment?.id) ? [segment.id] : [])),
  );

  events.forEach((event, index) => {
    const path = `/events/${index}`;
    if (event === null || typeof event !== "object") {
      issues.push(issue("shape.invalid", path, "Event must be an object."));
      return;
    }

    if (!isId(event.id)) {
      issues.push(
        issue(
          "id.invalid",
          `${path}/id`,
          "Event id (EV) must start with a letter and use only letters, digits, '_' or '-'.",
        ),
      );
    } else {
      rememberId(eventIds, event.id, index, `${path}/id`, "Event id", issues);
    }

    if (!isEventKind(event.kind)) {
      issues.push(
        issue(
          "event.kind",
          `${path}/kind`,
          "Event kind must be animation, caption, audio, narration, or transition.",
        ),
      );
    }

    const startOk = isSafeFrame(event.start);
    const endOk = isSafeFrame(event.end);
    if (!startOk) {
      issues.push(
        issue(
          "frame.invalid",
          `${path}/start`,
          "Event start must be a non-negative integer frame.",
        ),
      );
    }
    if (!endOk) {
      issues.push(
        issue(
          "frame.invalid",
          `${path}/end`,
          "Event end must be a non-negative integer frame.",
        ),
      );
    }
    if (startOk && endOk && event.end <= event.start) {
      issues.push(
        issue(
          "range.order",
          `${path}/end`,
          `Event ${label(event)} has an empty range [${event.start}, ${event.end}). End must be greater than start.`,
        ),
      );
    }
    if (duration !== undefined && startOk && event.start >= duration) {
      issues.push(
        issue(
          "range.out_of_bounds",
          `${path}/start`,
          `Event ${label(event)} starts at ${event.start}, outside [0, ${duration}).`,
        ),
      );
    }
    if (duration !== undefined && endOk && event.end > duration) {
      issues.push(
        issue(
          "range.out_of_bounds",
          `${path}/end`,
          `Event ${label(event)} ends at ${event.end}, past the project duration ${duration}.`,
        ),
      );
    }

    if (isEventKind(event.kind)) {
      checkPayload(event, path, issues);
    }

    checkEventLinks(event, index, path, segments, knownSegments, structureOk, issues);
  });

  return events;
}

function checkEventLinks(
  event: TimelineEvent,
  index: number,
  path: string,
  segments: readonly Segment[] | undefined,
  knownSegments: ReadonlySet<string>,
  structureOk: boolean,
  issues: TimelineIssue[],
): void {
  const startPath = `${path}/startSegmentId`;
  if (!isId(event.startSegmentId)) {
    issues.push(
      issue(
        "id.invalid",
        startPath,
        `Event ${label(event)} must record the segment id (SG) that contains its start frame.`,
      ),
    );
  } else if (!knownSegments.has(event.startSegmentId)) {
    issues.push(
      issue(
        "reference.broken",
        startPath,
        `Event ${label(event)} starts in unknown segment ${event.startSegmentId}.`,
      ),
    );
  }

  let linksKnown = true;
  if (!Array.isArray(event.crossSegmentLinks)) {
    linksKnown = false;
    issues.push(
      issue(
        "shape.invalid",
        `${path}/crossSegmentLinks`,
        `Event ${label(event)} must record crossSegmentLinks, an array of other segment ids it overlaps.`,
      ),
    );
  }

  if (Array.isArray(event.crossSegmentLinks)) {
    event.crossSegmentLinks.forEach((segmentId, linkIndex) => {
      const linkPath = `${path}/crossSegmentLinks/${linkIndex}`;
      if (!isId(segmentId)) {
        linksKnown = false;
        issues.push(
          issue(
            "id.invalid",
            linkPath,
            "Cross-segment link must be a segment id (SG).",
          ),
        );
        return;
      }
      if (!knownSegments.has(segmentId)) {
        linksKnown = false;
        issues.push(
          issue(
            "reference.broken",
            linkPath,
            `Event ${label(event)} links to unknown segment ${segmentId}.`,
          ),
        );
      }
    });
  }

  const transitionRecord = transitionField(event);
  if (transitionRecord.invalid) {
    issues.push(
      issue(
        "shape.invalid",
        `${path}/transition`,
        `Event ${label(event)} has a transition value that is not an object with fromSegmentId and toSegmentId.`,
      ),
    );
  } else if (transitionRecord.endpoints) {
    checkEndpointId(
      transitionRecord.endpoints.fromSegmentId,
      `${path}/transition/fromSegmentId`,
      event,
      knownSegments,
      "from",
      issues,
    );
    checkEndpointId(
      transitionRecord.endpoints.toSegmentId,
      `${path}/transition/toSegmentId`,
      event,
      knownSegments,
      "to",
      issues,
    );
  }

  const canPlace =
    structureOk &&
    segments !== undefined &&
    isSafeFrame(event.start) &&
    isSafeFrame(event.end) &&
    event.end > event.start &&
    isId(event.startSegmentId) &&
    knownSegments.has(event.startSegmentId) &&
    linksKnown &&
    !transitionRecord.invalid;

  if (!canPlace || !segments) {
    return;
  }

  const expected = placementFor(segments, event);
  if (expected.ambiguousStart) {
    issues.push(
      issue(
        "event.start_segment",
        startPath,
        `Event ${label(event)} starts at frame ${event.start}, which falls in more than one segment.`,
      ),
    );
    return;
  }
  if (expected.startSegmentId === undefined) {
    issues.push(
      issue(
        "event.start_segment",
        startPath,
        `Event ${label(event)} starts at frame ${event.start}, which is not inside any segment.`,
      ),
    );
    return;
  }
  if (event.startSegmentId !== expected.startSegmentId) {
    issues.push(
      issue(
        "event.start_segment",
        startPath,
        `Event ${label(event)} starts at frame ${event.start}, which belongs to ${expected.startSegmentId}, not ${event.startSegmentId}.`,
      ),
    );
  }
  if (!sameIds(event.crossSegmentLinks, expected.crossSegmentLinks)) {
    issues.push(
      issue(
        "event.cross_segment",
        `${path}/crossSegmentLinks`,
        `Event ${label(event)} overlaps ${formatIds(expected.crossSegmentLinks)} besides ${expected.startSegmentId}, but records ${formatIds(event.crossSegmentLinks)}.`,
      ),
    );
  }

  checkTransitionShape(event, index, expected, issues);
}

function checkTransitionShape(
  event: TimelineEvent,
  index: number,
  expected: ReturnType<typeof placementFor>,
  issues: TimelineIssue[],
): void {
  const startSegmentId = expected.startSegmentId;
  if (startSegmentId === undefined) {
    return;
  }
  const endpoints = transitionField(event).endpoints;
  const path = `/events/${index}/transition`;
  const crosses = expected.crossSegmentLinks.length > 0;

  if (event.kind !== "transition") {
    if (endpoints) {
      issues.push(
        issue(
          "event.transition",
          path,
          `Event ${label(event)} is ${event.kind} and cannot record transition from/to. Only transition events do.`,
        ),
      );
    }
    return;
  }

  if (!crosses) {
    if (endpoints) {
      issues.push(
        issue(
          "event.transition",
          path,
          `Transition ${label(event)} stays inside ${startSegmentId}, so it must not record from/to.`,
        ),
      );
    }
    return;
  }

  const toSegmentId = expected.crossSegmentLinks[expected.crossSegmentLinks.length - 1];
  if (toSegmentId === undefined) {
    return;
  }
  if (!endpoints) {
    issues.push(
      issue(
        "event.transition",
        path,
        `Transition ${label(event)} crosses segments and must record from ${startSegmentId} to ${toSegmentId}.`,
      ),
    );
    return;
  }
  if (
    endpoints.fromSegmentId !== startSegmentId ||
    endpoints.toSegmentId !== toSegmentId
  ) {
    issues.push(
      issue(
        "event.transition",
        path,
        `Transition ${label(event)} must record from ${startSegmentId} to ${toSegmentId}, not ${endpoints.fromSegmentId} to ${endpoints.toSegmentId}.`,
      ),
    );
  }
}

function checkEndpointId(
  segmentId: unknown,
  path: string,
  event: TimelineEvent,
  knownSegments: ReadonlySet<string>,
  side: "from" | "to",
  issues: TimelineIssue[],
): void {
  if (!isId(segmentId)) {
    issues.push(
      issue(
        "id.invalid",
        path,
        `Transition ${label(event)} must record a ${side} segment id.`,
      ),
    );
    return;
  }
  if (!knownSegments.has(segmentId)) {
    issues.push(
      issue(
        "reference.broken",
        path,
        `Transition ${label(event)} ${side} segment ${segmentId} does not exist.`,
      ),
    );
  }
}

function checkPayload(
  event: TimelineEvent,
  path: string,
  issues: TimelineIssue[],
): void {
  const payloadPath = `${path}/payload`;
  if (event.payload === null || typeof event.payload !== "object") {
    issues.push(
      issue("event.payload", payloadPath, `Event ${label(event)} is missing its payload.`),
    );
    return;
  }

  switch (event.kind) {
    case "animation": {
      const payload = event.payload;
      if (!isId(payload.targetId)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/targetId`,
            `Animation ${label(event)} needs a targetId consumers can share.`,
          ),
        );
      }
      if (!isOneOf(payload.preset, ANIMATION_PRESETS)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/preset`,
            "Animation preset must be fade, rise, or count-up.",
          ),
        );
      }
      return;
    }
    case "caption": {
      const payload = event.payload;
      if (!isBody(payload.text, CAPTION_MAX)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/text`,
            `Caption text must be a non-empty string up to ${CAPTION_MAX} characters.`,
          ),
        );
      }
      return;
    }
    case "audio": {
      const payload = event.payload;
      if (typeof payload.assetId !== "string" || !ASSET_ID_PATTERN.test(payload.assetId)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/assetId`,
            "Audio assetId must be a non-empty id (letters, digits, '.', '_' or '-').",
          ),
        );
      }
      if (!isOneOf(payload.role, AUDIO_ROLES)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/role`,
            "Audio role must be bed, sfx, or voice.",
          ),
        );
      }
      return;
    }
    case "narration": {
      const payload = event.payload;
      if (!isBody(payload.text, NARRATION_MAX)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/text`,
            `Narration text must be a non-empty string up to ${NARRATION_MAX} characters.`,
          ),
        );
      }
      return;
    }
    case "transition": {
      const payload = event.payload;
      if (!isOneOf(payload.style, TRANSITION_STYLES)) {
        issues.push(
          issue(
            "event.payload",
            `${payloadPath}/style`,
            "Transition style must be cut, fade, or wipe.",
          ),
        );
      }
      return;
    }
    default:
      return;
  }
}

function checkNarration(
  segments: readonly Segment[],
  events: readonly TimelineEvent[],
  issues: TimelineIssue[],
): void {
  const byId = new Map<string, TimelineEvent>();
  for (const event of events) {
    if (isId(event?.id) && !byId.has(event.id)) {
      byId.set(event.id, event);
    }
  }

  segments.forEach((segment, index) => {
    if (!segment || segment.narration === undefined) {
      return;
    }
    const path = `/segments/${index}/narration`;
    const note = segment.narration;
    if (note === null || typeof note !== "object") {
      issues.push(
        issue("narration.reference", path, "Narration note must be an object."),
      );
      return;
    }
    const hasScript = note.script !== undefined;
    const hasEvent = note.eventId !== undefined;
    if (!hasScript && !hasEvent) {
      issues.push(
        issue(
          "narration.reference",
          path,
          `Segment ${label(segment)} has an empty narration note. Include a script, an event id, or omit narration.`,
        ),
      );
    }
    if (hasScript && !isBody(note.script, NARRATION_MAX)) {
      issues.push(
        issue(
          "narration.reference",
          `${path}/script`,
          `Narration script on ${label(segment)} must be a non-empty string up to ${NARRATION_MAX} characters.`,
        ),
      );
    }
    if (!hasEvent) {
      return;
    }
    if (!isId(note.eventId)) {
      issues.push(
        issue(
          "id.invalid",
          `${path}/eventId`,
          `Narration event id on ${label(segment)} must be an event id (EV).`,
        ),
      );
      return;
    }
    const target = byId.get(note.eventId);
    if (!target) {
      issues.push(
        issue(
          "reference.broken",
          `${path}/eventId`,
          `Segment ${label(segment)} points at missing narration event ${note.eventId}.`,
        ),
      );
      return;
    }
    if (target.kind !== "narration") {
      issues.push(
        issue(
          "narration.reference",
          `${path}/eventId`,
          `Segment ${label(segment)} points at ${note.eventId}, which is ${target.kind}, not narration.`,
        ),
      );
    }
  });
}

function transitionField(event: TimelineEvent): {
  endpoints: { fromSegmentId: unknown; toSegmentId: unknown } | undefined;
  invalid: boolean;
} {
  if (!Object.prototype.hasOwnProperty.call(event, "transition")) {
    return { endpoints: undefined, invalid: false };
  }
  const value = (event as { transition?: unknown }).transition;
  if (value === undefined) {
    return { endpoints: undefined, invalid: false };
  }
  if (value === null || typeof value !== "object") {
    return { endpoints: undefined, invalid: true };
  }
  const record = value as { fromSegmentId?: unknown; toSegmentId?: unknown };
  return {
    endpoints: {
      fromSegmentId: record.fromSegmentId,
      toSegmentId: record.toSegmentId,
    },
    invalid: false,
  };
}

function rememberId(
  seen: Map<string, number>,
  id: string,
  index: number,
  path: string,
  noun: string,
  issues: TimelineIssue[],
): void {
  const first = seen.get(id);
  if (first !== undefined) {
    issues.push(
      issue(
        "id.duplicate",
        path,
        `${noun} ${id} is already used at index ${first}.`,
      ),
    );
    return;
  }
  seen.set(id, index);
}

function hasStructuralIssue(issues: readonly TimelineIssue[]): boolean {
  return issues.some((item) => {
    if (
      item.code === "segments.empty" ||
      item.code === "segments.gap" ||
      item.code === "segments.overlap" ||
      item.code === "segments.coverage" ||
      item.code === "duration.invalid"
    ) {
      return true;
    }
    if (!item.path.startsWith("/segments/")) {
      return false;
    }
    return (
      item.code === "frame.invalid" ||
      item.code === "range.order" ||
      item.code === "range.out_of_bounds" ||
      (item.code === "id.duplicate" && item.path.endsWith("/id"))
    );
  });
}

function sameIds(actual: readonly string[], expected: readonly string[]): boolean {
  return (
    actual.length === expected.length &&
    actual.every((id, index) => id === expected[index])
  );
}

function formatIds(ids: readonly string[]): string {
  if (ids.length === 0) {
    return "no segments";
  }
  return ids.join(", ");
}

function isId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

function isTitle(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= TITLE_MAX;
}

function isBody(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function isEventKind(value: unknown): value is TimelineEvent["kind"] {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function label(value: { id?: unknown }): string {
  return isId(value.id) ? value.id : "(invalid id)";
}

function issue(code: IssueCode, path: string, message: string): TimelineIssue {
  return { code, path, message };
}
