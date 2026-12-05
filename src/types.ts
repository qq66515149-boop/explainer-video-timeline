/**
 * Absolute-frame timeline for data explainer videos.
 *
 * Time is an integer frame. A project records one FPS. Every interval is
 * half-open: frame `f` belongs to `[start, end)` when `start <= f < end`.
 *
 * Scenes (SC) and segments (SG) are one structural layer. Each block has a
 * scene id and a segment id and a single `[start, end)`. The blocks are
 * ordered, touch at endpoints, do not overlap, and cover `[0, duration)`.
 * There is no second layer of scene ranges that contain segment ranges.
 *
 * Events (EV) are a separate layer. They may overlap each other and may
 * extend across segments. Each event records the segment that contains its
 * start frame and the other segments it overlaps. A transition that crosses
 * a segment boundary also records from/to segment ids.
 *
 * Narration is optional. A segment does not need a voiceover, and a
 * voiceover event does not need to match that segment's range.
 *
 * Visual, audio, and animation consumers should use these same ids.
 */

export type Frame = number;

/** Half-open frame interval `[start, end)`. */
export interface FrameRange {
  /** Inclusive start frame. */
  start: Frame;
  /** Exclusive end frame. */
  end: Frame;
}

export type EventKind =
  | "animation"
  | "caption"
  | "audio"
  | "narration"
  | "transition";

export type AnimationPreset = "fade" | "rise" | "count-up";

export type AudioRole = "bed" | "sfx" | "voice";

export type TransitionStyle = "cut" | "fade" | "wipe";

export interface AnimationPayload {
  targetId: string;
  preset: AnimationPreset;
}

export interface CaptionPayload {
  text: string;
}

export interface AudioPayload {
  assetId: string;
  role: AudioRole;
}

export interface NarrationPayload {
  text: string;
}

export interface TransitionPayload {
  style: TransitionStyle;
}

/** Endpoints of a transition that overlaps more than one segment. */
export interface TransitionEndpoints {
  fromSegmentId: string;
  toSegmentId: string;
}

/**
 * Optional narration note on a segment. This is metadata, not a second
 * timeline. `eventId` points at an EV of kind `narration` when one exists.
 */
export interface NarrationNote {
  script?: string;
  eventId?: string;
}

export interface Segment extends FrameRange {
  /** Segment id (SG). Unique on the structural layer. */
  id: string;
  /**
   * Scene id (SC) for this same block. Unique, and occupies the same
   * `[start, end)` as `id`.
   */
  sceneId: string;
  title: string;
  narration?: NarrationNote;
}

interface EventBase<K extends EventKind, P> extends FrameRange {
  /** Event id (EV). */
  id: string;
  kind: K;
  /** SG that contains `start`. */
  startSegmentId: string;
  /**
   * Other SGs this event overlaps, in structural-layer order.
   * Empty when the event stays inside `startSegmentId`.
   */
  crossSegmentLinks: readonly string[];
  payload: P;
}

export type AnimationEvent = EventBase<"animation", AnimationPayload>;
export type CaptionEvent = EventBase<"caption", CaptionPayload>;
export type AudioEvent = EventBase<"audio", AudioPayload>;
export type NarrationEvent = EventBase<"narration", NarrationPayload>;

export type TransitionEvent = EventBase<"transition", TransitionPayload> & {
  /**
   * Present only when the transition overlaps more than one segment.
   * `fromSegmentId` is the start segment. `toSegmentId` is the last
   * segment the transition overlaps.
   */
  transition?: TransitionEndpoints;
};

export type TimelineEvent =
  | AnimationEvent
  | CaptionEvent
  | AudioEvent
  | NarrationEvent
  | TransitionEvent;

export interface TimelineProject {
  id: string;
  title: string;
  /** Positive integer frames per second. One value for the whole project. */
  fps: number;
  /** Exclusive end frame. The project covers `[0, duration)`. */
  duration: Frame;
  /** Structural layer, in timeline order. */
  segments: readonly Segment[];
  /** Event layer, in authoring order. Overlap is allowed. */
  events: readonly TimelineEvent[];
}

type DraftBase<K extends EventKind, P> = FrameRange & {
  id: string;
  kind: K;
  payload: P;
  /** Filled from geometry when omitted. */
  startSegmentId?: string;
  /** Filled from geometry when omitted. */
  crossSegmentLinks?: readonly string[];
};

export type EventDraft =
  | DraftBase<"animation", AnimationPayload>
  | DraftBase<"caption", CaptionPayload>
  | DraftBase<"audio", AudioPayload>
  | DraftBase<"narration", NarrationPayload>
  | (DraftBase<"transition", TransitionPayload> & {
      /**
       * Filled when the transition crosses segments and this field is omitted.
       * A wrong explicit value is rejected.
       */
      transition?: TransitionEndpoints;
    });

export interface DefineTimelineInput {
  id: string;
  title: string;
  fps: number;
  /**
   * Exclusive project end. When omitted, the end of the last segment is used
   * after segments are ordered by start frame.
   */
  duration?: Frame;
  segments: readonly Segment[];
  events?: readonly EventDraft[];
}

export type IssueCode =
  | "shape.invalid"
  | "fps.invalid"
  | "duration.invalid"
  | "id.invalid"
  | "id.duplicate"
  | "title.invalid"
  | "frame.invalid"
  | "range.order"
  | "range.out_of_bounds"
  | "segments.empty"
  | "segments.gap"
  | "segments.overlap"
  | "segments.coverage"
  | "event.kind"
  | "event.payload"
  | "event.start_segment"
  | "event.cross_segment"
  | "event.transition"
  | "reference.broken"
  | "narration.reference";

export interface TimelineIssue {
  code: IssueCode;
  /** JSON-pointer-style path, or empty for the project root. */
  path: string;
  message: string;
}

export interface ActiveFrame {
  frame: Frame;
  segment: Segment | undefined;
  events: readonly TimelineEvent[];
}
