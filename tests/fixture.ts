import type { TimelineEvent, TimelineProject } from "../src/index.js";

export function twoSegments(): TimelineProject["segments"] {
  return [
    { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
    { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
  ];
}

export function project(
  overrides: Partial<TimelineProject> = {},
): TimelineProject {
  return {
    id: "demo",
    title: "Demo",
    fps: 30,
    duration: 100,
    segments: twoSegments(),
    events: [],
    ...overrides,
  };
}

export function captionEvent(options: {
  id?: string;
  start: number;
  end: number;
  startSegmentId: string;
  crossSegmentLinks?: readonly string[];
  text?: string;
}): TimelineEvent {
  return {
    id: options.id ?? "ev-cap",
    kind: "caption",
    start: options.start,
    end: options.end,
    startSegmentId: options.startSegmentId,
    crossSegmentLinks: options.crossSegmentLinks ?? [],
    payload: { text: options.text ?? "Hello" },
  };
}
