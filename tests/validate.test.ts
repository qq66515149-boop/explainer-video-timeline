import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TimelineValidationError,
  assertTimeline,
  validateTimeline,
  type TimelineEvent,
  type TimelineProject,
} from "../src/index.js";
import { captionEvent, project, twoSegments } from "./fixture.js";

function codes(value: TimelineProject): string[] {
  return validateTimeline(value).map((item) => item.code);
}

describe("structural layer", () => {
  it("accepts a contiguous half-open partition", () => {
    assert.deepEqual(codes(project()), []);
    assert.doesNotThrow(() => assertTimeline(project()));
  });

  it("rejects overlapping segments", () => {
    const issues = validateTimeline(
      project({
        segments: [
          { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 50 },
          { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
        ],
      }),
    );
    assert.ok(issues.some((item) => item.code === "segments.overlap"));
    assert.match(issues.map((item) => item.message).join("\n"), /sg-a and sg-b overlap on \[40, 50\)/);
  });

  it("rejects a gap, including a gap before the first segment", () => {
    const gapped = codes(
      project({
        segments: [
          { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
          { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 50, end: 100 },
        ],
      }),
    );
    assert.deepEqual(gapped, ["segments.gap"]);

    const late = validateTimeline(
      project({
        segments: [{ id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 10, end: 100 }],
      }),
    );
    assert.ok(late.some((item) => item.code === "segments.gap" && item.message.includes("[0, 10)")));
  });

  it("rejects a partition that does not end at the project duration", () => {
    const short = codes(
      project({
        segments: [
          { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
          { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 90 },
        ],
      }),
    );
    assert.deepEqual(short, ["segments.coverage"]);

    const long = codes(
      project({
        duration: 80,
        segments: twoSegments(),
      }),
    );
    assert.deepEqual(long, ["segments.coverage"]);
  });

  it("treats authoring order as the structural order", () => {
    const issues = codes(
      project({
        segments: [
          { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
          { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
        ],
      }),
    );
    assert.ok(issues.includes("segments.gap"));
    assert.ok(issues.includes("segments.overlap"));
  });

  it("rejects an empty layer, empty ranges, and non-integer frames", () => {
    assert.ok(codes(project({ segments: [] })).includes("segments.empty"));
    assert.ok(
      codes(
        project({
          segments: [
            { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 0 },
            { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 0, end: 100 },
          ],
        }),
      ).includes("range.order"),
    );
    assert.ok(
      codes(
        project({
          segments: [
            { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40.5 },
            { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
          ],
        }),
      ).includes("frame.invalid"),
    );
  });

  it("keeps scene ids and segment ids unique inside their own namespace", () => {
    assert.deepEqual(
      codes(
        project({
          segments: [
            { id: "open", sceneId: "open", title: "Open", start: 0, end: 40 },
            { id: "close", sceneId: "close", title: "Close", start: 40, end: 100 },
          ],
        }),
      ),
      [],
    );

    const duplicateScene = validateTimeline(
      project({
        segments: [
          { id: "sg-a", sceneId: "sc-shared", title: "Alpha", start: 0, end: 40 },
          { id: "sg-b", sceneId: "sc-shared", title: "Beta", start: 40, end: 100 },
        ],
      }),
    );
    assert.ok(
      duplicateScene.some(
        (item) => item.code === "id.duplicate" && item.path === "/segments/1/sceneId",
      ),
    );

    const duplicateSegment = codes(
      project({
        segments: [
          { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
          { id: "sg-a", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
        ],
      }),
    );
    assert.ok(duplicateSegment.includes("id.duplicate"));
  });
});

describe("project clock", () => {
  it("requires one positive integer fps and a positive duration", () => {
    for (const fps of [0, -1, 29.97, Number.NaN, Number.POSITIVE_INFINITY, 241]) {
      assert.ok(
        codes(project({ fps: fps as number })).includes("fps.invalid"),
        `expected fps ${String(fps)} to be invalid`,
      );
    }
    assert.deepEqual(codes(project({ fps: 24 })), []);
    assert.deepEqual(codes(project({ fps: 240 })), []);
    assert.ok(codes(project({ duration: 0 })).includes("duration.invalid"));
    assert.ok(codes(project({ duration: 1.5 })).includes("duration.invalid"));
  });

  it("reports a non-object project", () => {
    const issues = validateTimeline(null as unknown as TimelineProject);
    assert.deepEqual(issues.map((item) => item.code), ["shape.invalid"]);
  });
});

describe("events", () => {
  it("allows overlapping events and excludes the end boundary from the next segment", () => {
    const timeline = project({
      events: [
        captionEvent({ id: "ev-a", start: 0, end: 30, startSegmentId: "sg-a" }),
        captionEvent({
          id: "ev-b",
          start: 10,
          end: 50,
          startSegmentId: "sg-a",
          crossSegmentLinks: ["sg-b"],
        }),
        captionEvent({ id: "ev-edge", start: 30, end: 40, startSegmentId: "sg-a" }),
        captionEvent({ id: "ev-next", start: 40, end: 55, startSegmentId: "sg-b" }),
      ],
    });
    assert.deepEqual(codes(timeline), []);
  });

  it("rejects a missing or extra cross-segment link", () => {
    const missing = codes(
      project({
        events: [
          captionEvent({
            id: "ev-span",
            start: 30,
            end: 50,
            startSegmentId: "sg-a",
            crossSegmentLinks: [],
          }),
        ],
      }),
    );
    assert.deepEqual(missing, ["event.cross_segment"]);

    const extra = codes(
      project({
        events: [
          captionEvent({
            start: 10,
            end: 20,
            startSegmentId: "sg-a",
            crossSegmentLinks: ["sg-b"],
          }),
        ],
      }),
    );
    assert.deepEqual(extra, ["event.cross_segment"]);
  });

  it("rejects a start segment that does not contain the start frame", () => {
    const issues = validateTimeline(
      project({
        events: [captionEvent({ start: 10, end: 20, startSegmentId: "sg-b" })],
      }),
    );
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.code, "event.start_segment");
    assert.match(issues[0]?.message ?? "", /belongs to sg-a, not sg-b/);
  });

  it("rejects broken segment references and duplicate event ids", () => {
    const broken = codes(
      project({
        events: [captionEvent({ start: 10, end: 20, startSegmentId: "sg-missing" })],
      }),
    );
    assert.deepEqual(broken, ["reference.broken"]);

    const duplicate = codes(
      project({
        events: [
          captionEvent({ id: "ev-same", start: 0, end: 10, startSegmentId: "sg-a" }),
          captionEvent({ id: "ev-same", start: 10, end: 20, startSegmentId: "sg-a" }),
        ],
      }),
    );
    assert.ok(duplicate.includes("id.duplicate"));
  });

  it("rejects events outside the project and empty event ranges", () => {
    assert.ok(
      codes(
        project({
          events: [captionEvent({ start: 90, end: 120, startSegmentId: "sg-b" })],
        }),
      ).includes("range.out_of_bounds"),
    );
    assert.ok(
      codes(
        project({
          events: [captionEvent({ start: 100, end: 110, startSegmentId: "sg-b" })],
        }),
      ).includes("range.out_of_bounds"),
    );
    assert.ok(
      codes(
        project({
          events: [captionEvent({ start: 10, end: 10, startSegmentId: "sg-a" })],
        }),
      ).includes("range.order"),
    );
  });

  it("requires transition from/to only when a transition crosses segments", () => {
    const inside = project({
      events: [
        {
          id: "ev-fade",
          kind: "transition",
          start: 0,
          end: 12,
          startSegmentId: "sg-a",
          crossSegmentLinks: [],
          payload: { style: "fade" },
        },
      ],
    });
    assert.deepEqual(codes(inside), []);

    const insideWithEnds = codes(
      project({
        events: [
          {
            id: "ev-fade",
            kind: "transition",
            start: 0,
            end: 12,
            startSegmentId: "sg-a",
            crossSegmentLinks: [],
            payload: { style: "fade" },
            transition: { fromSegmentId: "sg-a", toSegmentId: "sg-b" },
          },
        ],
      }),
    );
    assert.deepEqual(insideWithEnds, ["event.transition"]);

    const crossing = project({
      events: [
        {
          id: "ev-wipe",
          kind: "transition",
          start: 30,
          end: 50,
          startSegmentId: "sg-a",
          crossSegmentLinks: ["sg-b"],
          payload: { style: "wipe" },
        },
      ],
    });
    assert.deepEqual(codes(crossing), ["event.transition"]);

    const wrongWay = validateTimeline(
      project({
        events: [
          {
            id: "ev-wipe",
            kind: "transition",
            start: 30,
            end: 50,
            startSegmentId: "sg-a",
            crossSegmentLinks: ["sg-b"],
            payload: { style: "wipe" },
            transition: { fromSegmentId: "sg-b", toSegmentId: "sg-a" },
          },
        ],
      }),
    );
    assert.equal(wrongWay[0]?.code, "event.transition");
    assert.match(wrongWay[0]?.message ?? "", /from sg-a to sg-b/);

    const captionWithEnds = codes(
      project({
        events: [
          {
            ...captionEvent({ start: 0, end: 10, startSegmentId: "sg-a" }),
            transition: { fromSegmentId: "sg-a", toSegmentId: "sg-b" },
          } as TimelineEvent,
        ],
      }),
    );
    assert.deepEqual(captionWithEnds, ["event.transition"]);
  });

  it("records the first and last segment when a transition spans more than two", () => {
    const timeline = project({
      duration: 90,
      segments: [
        { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 30 },
        { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 30, end: 60 },
        { id: "sg-c", sceneId: "sc-c", title: "Gamma", start: 60, end: 90 },
      ],
      events: [
        {
          id: "ev-long",
          kind: "transition",
          start: 20,
          end: 70,
          startSegmentId: "sg-a",
          crossSegmentLinks: ["sg-b", "sg-c"],
          payload: { style: "fade" },
          transition: { fromSegmentId: "sg-a", toSegmentId: "sg-c" },
        },
      ],
    });
    assert.deepEqual(codes(timeline), []);

    const longEvent = timeline.events[0];
    assert.equal(longEvent?.kind, "transition");
    if (longEvent?.kind !== "transition") {
      return;
    }
    const stoppedEarly = codes(
      project({
        duration: 90,
        segments: timeline.segments,
        events: [
          {
            ...longEvent,
            transition: { fromSegmentId: "sg-a", toSegmentId: "sg-b" },
          },
        ],
      }),
    );
    assert.deepEqual(stoppedEarly, ["event.transition"]);
  });

  it("rejects a payload that does not match the event kind", () => {
    const timeline = project({
      events: [
        {
          id: "ev-card",
          kind: "animation",
          start: 0,
          end: 10,
          startSegmentId: "sg-a",
          crossSegmentLinks: [],
          payload: { targetId: "", preset: "spin" },
        } as unknown as TimelineEvent,
      ],
    });
    const found = codes(timeline);
    assert.ok(found.includes("event.payload"));
    assert.equal(found.includes("id.invalid"), false);
  });
});

describe("narration", () => {
  it("allows segments with no voiceover", () => {
    assert.deepEqual(codes(project()), []);
  });

  it("allows a narration event whose range is not the segment range", () => {
    const timeline = project({
      segments: [
        {
          id: "sg-a",
          sceneId: "sc-a",
          title: "Alpha",
          start: 0,
          end: 40,
          narration: {
            script: "A short line that does not fill the segment.",
            eventId: "ev-vo",
          },
        },
        { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
      ],
      events: [
        {
          id: "ev-vo",
          kind: "narration",
          start: 8,
          end: 24,
          startSegmentId: "sg-a",
          crossSegmentLinks: [],
          payload: { text: "A short line that does not fill the segment." },
        },
      ],
    });
    assert.deepEqual(codes(timeline), []);
  });

  it("allows one narration event to be referenced by more than one segment", () => {
    const shared = {
      id: "ev-vo",
      kind: "narration" as const,
      start: 20,
      end: 60,
      startSegmentId: "sg-a",
      crossSegmentLinks: ["sg-b"],
      payload: { text: "This line crosses the cut." },
    };
    const timeline = project({
      segments: [
        {
          id: "sg-a",
          sceneId: "sc-a",
          title: "Alpha",
          start: 0,
          end: 40,
          narration: { eventId: "ev-vo" },
        },
        {
          id: "sg-b",
          sceneId: "sc-b",
          title: "Beta",
          start: 40,
          end: 100,
          narration: { eventId: "ev-vo" },
        },
      ],
      events: [shared],
    });
    assert.deepEqual(codes(timeline), []);
  });

  it("rejects a missing narration event and a non-narration target", () => {
    const missing = codes(
      project({
        segments: [
          {
            id: "sg-a",
            sceneId: "sc-a",
            title: "Alpha",
            start: 0,
            end: 40,
            narration: { eventId: "ev-missing" },
          },
          twoSegments()[1]!,
        ],
      }),
    );
    assert.deepEqual(missing, ["reference.broken"]);

    const wrongKind = codes(
      project({
        segments: [
          {
            id: "sg-a",
            sceneId: "sc-a",
            title: "Alpha",
            start: 0,
            end: 40,
            narration: { eventId: "ev-cap" },
          },
          twoSegments()[1]!,
        ],
        events: [captionEvent({ id: "ev-cap", start: 0, end: 10, startSegmentId: "sg-a" })],
      }),
    );
    assert.deepEqual(wrongKind, ["narration.reference"]);
  });

  it("rejects an empty narration note", () => {
    const issues = codes(
      project({
        segments: [
          { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40, narration: {} },
          twoSegments()[1]!,
        ],
      }),
    );
    assert.deepEqual(issues, ["narration.reference"]);
  });
});

describe("assertTimeline", () => {
  it("throws a validation error that keeps every issue", () => {
    assert.throws(
      () => assertTimeline(project({ fps: 0, segments: [] })),
      (error: unknown) => {
        assert.ok(error instanceof TimelineValidationError);
        assert.ok(error.issues.length >= 2);
        assert.match(error.message, /fps.invalid/);
        return true;
      },
    );
  });
});
