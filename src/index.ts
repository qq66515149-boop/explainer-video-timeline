export type {
  ActiveFrame,
  AnimationEvent,
  AnimationPayload,
  AnimationPreset,
  AudioEvent,
  AudioPayload,
  AudioRole,
  CaptionEvent,
  CaptionPayload,
  DefineTimelineInput,
  EventDraft,
  EventKind,
  Frame,
  FrameRange,
  IssueCode,
  NarrationEvent,
  NarrationNote,
  NarrationPayload,
  Segment,
  TimelineEvent,
  TimelineIssue,
  TimelineProject,
  TransitionEndpoints,
  TransitionEvent,
  TransitionPayload,
  TransitionStyle,
} from "./types.js";

export { TimelineValidationError } from "./issues.js";
export { defineTimeline } from "./define.js";
export { assertTimeline, validateTimeline } from "./validate.js";
export {
  activeAtFrame,
  eventById,
  eventsAtFrame,
  segmentAtFrame,
  segmentById,
  segmentBySceneId,
} from "./query.js";
export {
  formatTimecode,
  framesToSeconds,
  rangeContainsFrame,
  rangesOverlap,
} from "./frames.js";
