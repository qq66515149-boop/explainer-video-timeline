import { defineTimeline } from "../../src/index.js";

/**
 * Eight-second briefing at 30 fps.
 * Narration is attached only to Revenue, and its event does not cover
 * that whole segment. The bed spans every segment. The wipe crosses the
 * Revenue/Regions cut. The revenue card ends on that cut, and the regions
 * card starts on the same frame, which belongs to Regions.
 */
export const timeline = defineTimeline({
  id: "northwind-q3",
  title: "Northwind Q3 briefing",
  fps: 30,
  duration: 240,
  segments: [
    {
      id: "sg-open",
      sceneId: "sc-open",
      title: "The quarter",
      start: 0,
      end: 60,
    },
    {
      id: "sg-revenue",
      sceneId: "sc-revenue",
      title: "Revenue",
      start: 60,
      end: 150,
      narration: {
        script: "Revenue landed at 4.2 million, up 18 percent year over year.",
        eventId: "ev-vo-revenue",
      },
    },
    {
      id: "sg-regions",
      sceneId: "sc-regions",
      title: "Regions",
      start: 150,
      end: 210,
    },
    {
      id: "sg-close",
      sceneId: "sc-close",
      title: "What changed",
      start: 210,
      end: 240,
    },
  ],
  events: [
    {
      id: "ev-fade-open",
      kind: "transition",
      start: 0,
      end: 12,
      payload: { style: "fade" },
    },
    {
      id: "ev-title-open",
      kind: "caption",
      start: 8,
      end: 52,
      payload: { text: "Three numbers behind the quarter." },
    },
    {
      id: "ev-bed",
      kind: "audio",
      start: 0,
      end: 240,
      payload: { assetId: "bed-quiet", role: "bed" },
    },
    {
      id: "ev-card-revenue",
      kind: "animation",
      start: 72,
      end: 150,
      payload: { targetId: "card-revenue", preset: "count-up" },
    },
    {
      id: "ev-vo-revenue",
      kind: "narration",
      start: 66,
      end: 138,
      payload: {
        text: "Revenue landed at 4.2 million, up 18 percent year over year.",
      },
    },
    {
      id: "ev-vo-audio",
      kind: "audio",
      start: 66,
      end: 138,
      payload: { assetId: "vo-revenue", role: "voice" },
    },
    {
      id: "ev-wipe-regions",
      kind: "transition",
      start: 140,
      end: 162,
      payload: { style: "wipe" },
    },
    {
      id: "ev-card-regions",
      kind: "animation",
      start: 150,
      end: 204,
      payload: { targetId: "card-regions", preset: "rise" },
    },
    {
      id: "ev-caption-regions",
      kind: "caption",
      start: 156,
      end: 204,
      payload: { text: "North led. West slowed." },
    },
    {
      id: "ev-sting",
      kind: "audio",
      start: 212,
      end: 236,
      payload: { assetId: "sting-soft", role: "sfx" },
    },
    {
      id: "ev-caption-close",
      kind: "caption",
      start: 214,
      end: 234,
      payload: { text: "The shape held. The mix moved." },
    },
  ],
});
