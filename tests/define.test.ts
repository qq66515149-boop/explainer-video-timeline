import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TimelineValidationError,
  defineTimeline,
  eventById,
  validateTimeline,
} from "../src/index.js";

const segments = [
  { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
  { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
] as const;

describe("defineTimeline", () => {
  it("orders segments, derives duration, and records geometric links", () => {
    const timeline = defineTimeline({
      id: "demo",
      title: "Demo",
      fps: 30,
      segments: [...segments],
      events: [
        {
          id: "ev-bed",
          kind: "audio",
          start: 0,
          end: 100,
          payload: { assetId: "bed.main", role: "bed" },
        },
        {
          id: "ev-wipe",
          kind: "transition",
          start: 30,
          end: 55,
          payload: { style: "wipe" },
        },
        {
          id: "ev-fade",
          kind: "transition",
          start: 0,
          end: 8,
          payload: { style: "fade" },
        },
      ],
    });

    assert.deepEqual(
      timeline.segments.map((segment) => segment.id),
      ["sg-a", "sg-b"],
    );
    assert.equal(timeline.duration, 100);
    assert.deepEqual(validateTimeline(timeline), []);

    const bed = eventById(timeline, "ev-bed");
    assert.equal(bed?.startSegmentId, "sg-a");
    assert.deepEqual(bed?.crossSegmentLinks, ["sg-b"]);

    const wipe = eventById(timeline, "ev-wipe");
    assert.equal(wipe?.kind, "transition");
    if (wipe?.kind === "transition") {
      assert.equal(wipe.startSegmentId, "sg-a");
      assert.deepEqual(wipe.crossSegmentLinks, ["sg-b"]);
      assert.deepEqual(wipe.transition, {
        fromSegmentId: "sg-a",
        toSegmentId: "sg-b",
      });
    }

    const fade = eventById(timeline, "ev-fade");
    assert.equal(fade?.crossSegmentLinks.length, 0);
    assert.equal(
      fade !== undefined && Object.prototype.hasOwnProperty.call(fade, "transition"),
      false,
    );
  });

  it("fills a transition that crosses three segments from the first to the last", () => {
    const timeline = defineTimeline({
      id: "spans",
      title: "Spans",
      fps: 24,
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
          payload: { style: "fade" },
        },
      ],
    });
    const event = eventById(timeline, "ev-long");
    assert.equal(event?.startSegmentId, "sg-a");
    assert.deepEqual(event?.crossSegmentLinks, ["sg-b", "sg-c"]);
    assert.equal(event?.kind, "transition");
    if (event?.kind === "transition") {
      assert.deepEqual(event.transition, {
        fromSegmentId: "sg-a",
        toSegmentId: "sg-c",
      });
    }
  });

  it("does not overwrite an explicit link that disagrees with the frames", () => {
    assert.throws(
      () =>
        defineTimeline({
          id: "demo",
          title: "Demo",
          fps: 30,
          duration: 100,
          segments: [
            { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
            { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
          ],
          events: [
            {
              id: "ev-wipe",
              kind: "transition",
              start: 30,
              end: 50,
              payload: { style: "wipe" },
              transition: { fromSegmentId: "sg-b", toSegmentId: "sg-a" },
            },
          ],
        }),
      (error: unknown) => {
        assert.ok(error instanceof TimelineValidationError);
        assert.ok(error.issues.some((item) => item.code === "event.transition"));
        return true;
      },
    );
  });

  it("keeps a voice event off segments that have no narration", () => {
    const timeline = defineTimeline({
      id: "voice",
      title: "Voice",
      fps: 30,
      duration: 100,
      segments: [
        { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
        { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
      ],
      events: [
        {
          id: "ev-voice",
          kind: "audio",
          start: 48,
          end: 70,
          payload: { assetId: "vo.beta", role: "voice" },
        },
      ],
    });
    assert.equal(timeline.segments[0]?.narration, undefined);
    assert.equal(timeline.segments[1]?.narration, undefined);
    assert.equal(eventById(timeline, "ev-voice")?.startSegmentId, "sg-b");
  });

  it("copies and freezes the project", () => {
    const input = {
      id: "demo",
      title: "Demo",
      fps: 30,
      duration: 100,
      segments: [
        { id: "sg-a", sceneId: "sc-a", title: "Alpha", start: 0, end: 40 },
        { id: "sg-b", sceneId: "sc-b", title: "Beta", start: 40, end: 100 },
      ],
      events: [
        {
          id: "ev-cap",
          kind: "caption" as const,
          start: 4,
          end: 20,
          payload: { text: "Hello" },
        },
      ],
    };
    const timeline = defineTimeline(input);
    input.segments[0]!.title = "Changed";
    assert.equal(timeline.segments[0]?.title, "Alpha");
    assert.equal(Object.isFrozen(timeline), true);
    assert.equal(Object.isFrozen(timeline.events[0]?.payload), true);
    assert.throws(() => {
      (timeline.segments[0] as { title: string }).title = "Nope";
    }, TypeError);
  });

  it("rejects a non-object input", () => {
    assert.throws(
      () => defineTimeline(null as never),
      TimelineValidationError,
    );
  });
});
