import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeAtFrame, defineTimeline } from "../src/index.js";

describe("readme quick start", () => {
  it("matches the documented snippet", () => {
    const timeline = defineTimeline({
      id: "q3-brief",
      title: "Q3 brief",
      fps: 30,
      duration: 180,
      segments: [
        { id: "sg-open", sceneId: "sc-open", title: "Open", start: 0, end: 90 },
        { id: "sg-metric", sceneId: "sc-metric", title: "Revenue", start: 90, end: 180 },
      ],
      events: [
        {
          id: "ev-card",
          kind: "animation",
          start: 96,
          end: 170,
          payload: { targetId: "card-revenue", preset: "count-up" },
        },
      ],
    });

    const frame = activeAtFrame(timeline, 120);
    assert.equal(frame.segment?.sceneId, "sc-metric");
    assert.deepEqual(
      frame.events.map((event) => event.id),
      ["ev-card"],
    );
    assert.equal(frame.events[0]?.startSegmentId, "sg-metric");
    assert.deepEqual(frame.events[0]?.crossSegmentLinks, []);
  });
});
