import { isSafeFrame, rangeContainsFrame } from "./frames.js";
import type { ActiveFrame, Frame, Segment, TimelineEvent, TimelineProject } from "./types.js";

/** The structural block that contains `frame`, if the frame is inside the project. */
export function segmentAtFrame(
  project: TimelineProject,
  frame: Frame,
): Segment | undefined {
  if (!isSafeFrame(frame)) {
    return undefined;
  }
  return project.segments.find((segment) => rangeContainsFrame(segment, frame));
}

export function segmentById(
  project: TimelineProject,
  id: string,
): Segment | undefined {
  return project.segments.find((segment) => segment.id === id);
}

export function segmentBySceneId(
  project: TimelineProject,
  sceneId: string,
): Segment | undefined {
  return project.segments.find((segment) => segment.sceneId === sceneId);
}

export function eventById(
  project: TimelineProject,
  id: string,
): TimelineEvent | undefined {
  return project.events.find((event) => event.id === id);
}

/**
 * Events whose half-open range contains `frame`, in authoring order.
 * Overlapping events are all returned. A non-integer frame matches nothing.
 */
export function eventsAtFrame(
  project: TimelineProject,
  frame: Frame,
): readonly TimelineEvent[] {
  if (!isSafeFrame(frame)) {
    return [];
  }
  return project.events.filter((event) => rangeContainsFrame(event, frame));
}

/** Segment and events a visual, audio, or animation consumer should read at `frame`. */
export function activeAtFrame(project: TimelineProject, frame: Frame): ActiveFrame {
  return {
    frame,
    segment: segmentAtFrame(project, frame),
    events: eventsAtFrame(project, frame),
  };
}
