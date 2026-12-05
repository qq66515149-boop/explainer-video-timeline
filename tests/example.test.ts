import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeFrame, renderSvg } from "../examples/data-explainer/render-svg.js";
import { timeline } from "../examples/data-explainer/timeline.js";
import {
  defineTimeline,
  eventById,
  eventsAtFrame,
  segmentAtFrame,
  validateTimeline,
} from "../src/index.js";

describe("sample timeline", () => {
  it("is a valid project with optional narration and shared ids", () => {
    assert.deepEqual(validateTimeline(timeline), []);
    assert.equal(timeline.fps, 30);
    assert.equal(timeline.duration, 240);

    const bed = eventById(timeline, "ev-bed");
    assert.equal(bed?.startSegmentId, "sg-open");
    assert.deepEqual(bed?.crossSegmentLinks, ["sg-revenue", "sg-regions", "sg-close"]);

    const wipe = eventById(timeline, "ev-wipe-regions");
    assert.equal(wipe?.kind, "transition");
    if (wipe?.kind === "transition") {
      assert.equal(wipe.startSegmentId, "sg-revenue");
      assert.deepEqual(wipe.crossSegmentLinks, ["sg-regions"]);
      assert.deepEqual(wipe.transition, {
        fromSegmentId: "sg-revenue",
        toSegmentId: "sg-regions",
      });
    }

    const fade = eventById(timeline, "ev-fade-open");
    assert.equal(
      fade !== undefined && Object.prototype.hasOwnProperty.call(fade, "transition"),
      false,
    );

    const voiceover = eventById(timeline, "ev-vo-revenue");
    assert.equal(voiceover?.start, 66);
    assert.equal(voiceover?.end, 138);
    assert.notEqual(voiceover?.end, timeline.segments[1]?.end);
    assert.equal(timeline.segments[0]?.narration, undefined);
    assert.equal(timeline.segments[2]?.narration, undefined);
    assert.equal(timeline.segments[3]?.narration, undefined);
    assert.equal(timeline.segments[1]?.narration?.eventId, "ev-vo-revenue");
  });
});

describe("example frames", () => {
  it("follows the same segment and event ids at every frame", () => {
    for (let frame = 0; frame < timeline.duration; frame += 1) {
      const view = describeFrame(timeline, frame);
      const segment = segmentAtFrame(timeline, frame);
      const events = eventsAtFrame(timeline, frame).map((event) => event.id);
      assert.equal(view.segment?.id, segment?.id);
      assert.deepEqual(view.events.map((event) => event.id), events);
      assert.match(
        view.svg,
        new RegExp(
          `frame ${frame} scene ${segment?.sceneId} segment ${segment?.id} events ${events.join(",")}`,
        ),
      );
    }
  });

  it("shows the open, the count-up, and the half-open region cut", () => {
    const open = describeFrame(timeline, 24);
    assert.equal(open.segment?.sceneId, "sc-open");
    assert.match(open.svg, /Three numbers behind the quarter/);

    const countStart = renderSvg(timeline, 72);
    assert.match(countStart, /\$0\.0M/);
    assert.match(countStart, /card-revenue/);

    const countEnd = renderSvg(timeline, 149);
    assert.match(countEnd, /\$4\.2M/);
    assert.equal(describeFrame(timeline, 149).segment?.id, "sg-revenue");
    assert.equal(
      describeFrame(timeline, 150).events.some((event) => event.id === "ev-card-regions"),
      true,
    );

    const lastRevenue = describeFrame(timeline, 149);
    assert.equal(lastRevenue.segment?.id, "sg-revenue");
    assert.match(lastRevenue.svg, /frame 149 scene sc-revenue segment sg-revenue/);
    assert.match(lastRevenue.svg, /sg-revenue → sg-regions/);

    const firstRegion = describeFrame(timeline, 150);
    assert.equal(firstRegion.segment?.id, "sg-regions");
    assert.equal(firstRegion.segment?.title, "Regions");
    assert.match(firstRegion.svg, /frame 150 scene sc-regions segment sg-regions/);
    assert.match(firstRegion.svg, /sg-revenue → sg-regions/);

    const regions = renderSvg(timeline, 180);
    assert.match(regions, /North/);
    assert.match(regions, /46%/);
    assert.match(regions, /North led\. West slowed\./);
  });

  it("escapes caption text in the svg", () => {
    const marked = defineTimeline({
      id: "marks",
      title: "Marks & cuts",
      fps: 24,
      duration: 24,
      segments: [{ id: "sg-a", sceneId: "sc-a", title: "A & B", start: 0, end: 24 }],
      events: [
        {
          id: "ev-cap",
          kind: "caption",
          start: 0,
          end: 12,
          payload: { text: "A & B <C>" },
        },
      ],
    });
    const svg = renderSvg(marked, 0);
    assert.match(svg, /A &amp; B &lt;C&gt;/);
    assert.equal(svg.includes("A & B <C>"), false);
  });
});
