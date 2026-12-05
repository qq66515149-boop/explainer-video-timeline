import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeAtFrame, defineTimeline, segmentById, segmentBySceneId } from "../src/index.js";

const timeline = defineTimeline({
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
      id: "ev-a",
      kind: "caption",
      start: 0,
      end: 40,
      payload: { text: "First" },
    },
    {
      id: "ev-b",
      kind: "caption",
      start: 30,
      end: 50,
      payload: { text: "Across" },
    },
    {
      id: "ev-c",
      kind: "caption",
      start: 40,
      end: 60,
      payload: { text: "Second" },
    },
  ],
});

describe("queries", () => {
  it("gives a boundary frame to the segment that starts there", () => {
    assert.equal(activeAtFrame(timeline, 39).segment?.id, "sg-a");
    assert.equal(activeAtFrame(timeline, 40).segment?.id, "sg-b");
    assert.equal(activeAtFrame(timeline, 99).segment?.id, "sg-b");
    assert.equal(activeAtFrame(timeline, 100).segment, undefined);
    assert.equal(activeAtFrame(timeline, -1).segment, undefined);
    assert.deepEqual(activeAtFrame(timeline, 10.5).events, []);
  });

  it("returns every event that contains the frame, in authoring order", () => {
    assert.deepEqual(
      activeAtFrame(timeline, 35).events.map((event) => event.id),
      ["ev-a", "ev-b"],
    );
    assert.deepEqual(
      activeAtFrame(timeline, 40).events.map((event) => event.id),
      ["ev-b", "ev-c"],
    );
    assert.deepEqual(activeAtFrame(timeline, 39).events.map((event) => event.id), [
      "ev-a",
      "ev-b",
    ]);
  });

  it("looks up scenes and segments by the same ids consumers share", () => {
    assert.equal(segmentById(timeline, "sg-b")?.sceneId, "sc-b");
    assert.equal(segmentBySceneId(timeline, "sc-a")?.id, "sg-a");
    assert.equal(segmentById(timeline, "sc-a"), undefined);
  });
});
