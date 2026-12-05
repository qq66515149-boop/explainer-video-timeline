# explainer-video-timeline

Absolute-frame timeline toolkit for data explainer videos.

The library models one project clock, one structural layer of scenes and segments, and an event layer for animation, captions, audio, narration, and transitions. A short example plays a fictional quarterly briefing back from that model: chapter titles, data cards, and timed events, all keyed by the same ids.

Version 0.1.0 is the timeline core and a local visual player. It does not load media files.

## Why absolute frames

Picture, animation, and sound meet on a frame, not on a rounded second. The project stores one integer FPS. Every boundary is an integer frame. Seconds are derived for display:

```ts
framesToSeconds(90, 30); // 3
formatTimecode(90, 30);  // 00:00:03:00
```

Intervals are half-open `[start, end)`. Frame `f` is inside when `start <= f < end`. A cut at frame 150 belongs to the next segment. An event that ends at 150 does not cover frame 150. Two ranges that only touch at an endpoint do not overlap.

FPS has to be an integer from 1 to 240. A rate such as 29.97 is a clock conversion, not a frame step. Keep the frame number as the source of truth and store the integer rate the timeline actually advances (often 30).

## Install

This package lives in this repository. From a checkout:

```bash
npm install
npm test
npm run build
```

Node.js 20 or newer is required. The package name is `explainer-video-timeline`. It is built as ESM. After `npm run build`, the entry point is `dist/index.js`.

## Quick start

```ts
import { activeAtFrame, defineTimeline } from "explainer-video-timeline";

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
frame.segment?.sceneId; // "sc-metric"
frame.events.map((event) => event.id); // ["ev-card"]
```

`defineTimeline` orders the structural layer by start frame. When `duration` is omitted, it uses the exclusive end of the last segment. Omitted `startSegmentId`, `crossSegmentLinks`, and crossing-transition endpoints are filled from the geometry. An explicit value that disagrees with the frames is an error.

`activeAtFrame` is the read API for a visual, audio, or animation consumer. Pass it the same frame number the renderer is on.

## The SC / SG / EV model

Scenes (SC) and segments (SG) are the same layer. Each block has a `sceneId` and a segment `id`, and one half-open range. Those ids may match, or they may differ when a consumer wants to tell the scene key from the segment key. They still occupy the same frames. Blocks are ordered, meet at endpoints, do not overlap, and cover `[0, duration)`. There is no second layer in which a scene range contains several segment ranges.

Events (EV) are separate. They may overlap each other and may run across segments. Every event records:

- `startSegmentId` — the SG that contains the start frame
- `crossSegmentLinks` — the other SGs the event overlaps, in layer order

A transition that overlaps more than one segment also records `transition.fromSegmentId` and `transition.toSegmentId`. The start segment is `from`. The last overlapped segment is `to`. A transition that stays inside one segment does not record endpoints.

Narration is optional. A segment may omit it. A narration event does not have to match the segment's range, and more than one segment may point at the same narration event. An audio event with `role: "voice"` is the sound asset. It is not required to line up one-to-one with segments either.

```
frames     0        60            150        210   240
SC/SG      | sc-open | sc-revenue | sc-regions | sc-close |
           | sg-open | sg-revenue | sg-regions | sg-close |
bed        |================ ev-bed (spans every SG) ====|
voice                 |-- ev-vo-revenue --|
card                    |---- ev-card-revenue ---|
wipe                              |-- ev-wipe --|
regions                           |-- ev-card-regions --|
```

The sample in `examples/data-explainer/timeline.ts` is this shape. Downstream graphics, audio, and animation should keep using these SC, SG, and EV ids rather than inventing a parallel cut list.

## Validation

`validateTimeline` checks a finished project and returns issues. `assertTimeline` throws `TimelineValidationError`. `defineTimeline` validates after it fills links.

Checked cases include:

- integer FPS and a positive duration
- unique project, scene, segment, and event ids
- half-open ranges (`end > start`, integer frames, inside the project)
- a structural layer with no gaps and no overlaps, covering `[0, duration)`
- each event's start segment and cross-segment links matching the frames
- transition from/to when, and only when, a transition crosses segments
- narration notes that point at a real narration event

Issue `code` values are stable: `shape.invalid`, `fps.invalid`, `duration.invalid`, `id.invalid`, `id.duplicate`, `title.invalid`, `frame.invalid`, `range.order`, `range.out_of_bounds`, `segments.empty`, `segments.gap`, `segments.overlap`, `segments.coverage`, `event.kind`, `event.payload`, `event.start_segment`, `event.cross_segment`, `event.transition`, `reference.broken`, `narration.reference`.

`validateTimeline` does not reorder segments. The array order is the structural order. `defineTimeline` sorts first, then validates.

## Example

The example is a program monitor for the Northwind Q3 briefing (fictional figures, 240 frames, 30 fps). It is not a Remotion project. Remotion is a natural consumer of the same API (`useCurrentFrame()` into `activeAtFrame`), and this repo does not download Chromium to render one.

Preview in a browser:

```bash
npm run example:preview
```

Open `http://127.0.0.1:4173`. Space plays and pauses. The arrow keys step one frame. If that port is taken, set `PORT` and run the command again.

Export still SVGs and a contact sheet:

```bash
npm run example:stills
```

Files land in `examples/data-explainer/dist/stills/`. Open `contact-sheet.html` in a browser. Pass frame numbers to export a different set:

```bash
npm run example:stills -- 0 150 180
```

Frame 149 is still Revenue. Frame 150 is the first frame of Regions, and the wipe that started in Revenue is still active. That is the half-open cut.

A Remotion composition would read the same object:

```tsx
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { activeAtFrame } from "explainer-video-timeline";
import { timeline } from "./timeline";

export function Explainer() {
  const { segment, events } = activeAtFrame(timeline, useCurrentFrame());
  return (
    <AbsoluteFill>
      <h1>{segment?.title}</h1>
      <p>{events.map((event) => event.id).join(", ")}</p>
    </AbsoluteFill>
  );
}
```

That snippet is illustrative. Remotion is not a dependency of this package, and the file above is not part of the build.

## API

| Export | Role |
| --- | --- |
| `defineTimeline` | Build, fill links, validate, and freeze a project |
| `validateTimeline` | Return issues for a finished project |
| `assertTimeline` | Throw `TimelineValidationError` when issues exist |
| `activeAtFrame` | Segment and events at one frame |
| `segmentAtFrame`, `segmentById`, `segmentBySceneId` | Structural lookups |
| `eventById`, `eventsAtFrame` | Event lookups |
| `rangesOverlap`, `rangeContainsFrame` | Half-open helpers |
| `framesToSeconds`, `formatTimecode` | Display conversion |

Event kinds are `animation`, `caption`, `audio`, `narration`, and `transition`. Animation presets are `fade`, `rise`, and `count-up`. Audio roles are `bed`, `sfx`, and `voice`. Transition styles are `cut`, `fade`, and `wipe`.

## Development

```bash
npm run check
```

`check` typechecks, runs the tests, builds `dist/`, and exports the example stills. CI runs the same steps on Node 20 and 22.

## Limitations

- One integer FPS for the whole project. Drop-frame rates are not stored.
- Each scene id maps to exactly one segment block. Scenes are not containers for a nested segment timeline.
- The library records ids and ranges. It does not load pictures, audio files, or fonts, and it does not tween a design tool.
- The example player draws SVG. It does not encode a video file.
- Ids are ASCII (`letter`, then letters, digits, `_`, or `-`, up to 64 characters) so they stay stable keys across graphics and audio.

## License

MIT. Copyright (c) 2026 Chen yu.

## 中文说明

`explainer-video-timeline` 是一个面向数据解说视频的时间轴库。时间单位是绝对帧，整个项目只记录一个整数 FPS。所有区间都是半开区间 `[start, end)`：包含起点帧，不包含终点帧。只在边界相接的两段不重叠，例如 `[0, 150)` 与 `[150, 210)`。

场景（SC）和片段（SG）是同一层。每个结构块同时有 `sceneId` 和片段 `id`，并占用同一段帧。这些块按起点排序后首尾相接，铺满 `[0, duration)`。这里没有“场景时间里面再嵌一套片段时间”的第二层。

事件（EV）是另一层，包括动画、字幕、音频、旁白和转场。事件可以互相重叠，也可以跨片段。每个事件记录起始片段 `startSegmentId`，以及除此之外还覆盖到的片段 `crossSegmentLinks`。跨片段的转场再记录 `fromSegmentId` 和 `toSegmentId`。只留在一个片段内的转场不记录这对端点。

旁白是可选的。片段可以没有口播；口播事件也不必和片段等长，多个片段也可以指向同一条旁白事件。画面、声音和动画应继续使用这里的 SC、SG、EV 标识。

在仓库里安装并检查：

```bash
npm install
npm test
npm run build
npm run example:preview
npm run example:stills
```

`example:preview` 在本机打开 8 秒的示例成片监视器。`example:stills` 导出若干 SVG 静帧。示例公司与数字是虚构的。本仓库不附带 Remotion 渲染，也不读取任何媒体文件。
