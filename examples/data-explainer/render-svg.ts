import {
  activeAtFrame,
  formatTimecode,
  type TimelineEvent,
  type TimelineProject,
} from "../../src/index.js";

const WIDTH = 1280;
const HEIGHT = 720;

const COLOR = {
  bg: "#10131a",
  panel: "#181d27",
  panelHot: "#232a38",
  ink: "#f4f0e6",
  muted: "#9aa3b2",
  faint: "#667084",
  line: "#2c3342",
  accent: "#f0b429",
  mint: "#8fd0b0",
  blue: "#9eb7e8",
  coral: "#e28b84",
  black: "#07080c",
} as const;

const SANS = "Liberation Sans, DejaVu Sans, sans-serif";
const SERIF = "Liberation Serif, Times New Roman, serif";

interface MetricCard {
  kind: "metric";
  eyebrow: string;
  value: number;
  decimals: number;
  prefix: string;
  suffix: string;
  delta: string;
  note: string;
}

interface BarsCard {
  kind: "bars";
  eyebrow: string;
  rows: readonly { label: string; share: number }[];
}

const CARDS: Record<string, MetricCard | BarsCard> = {
  "card-revenue": {
    kind: "metric",
    eyebrow: "Net revenue",
    value: 4.2,
    decimals: 1,
    prefix: "$",
    suffix: "M",
    delta: "+18%",
    note: "vs Q2",
  },
  "card-regions": {
    kind: "bars",
    eyebrow: "Regional share",
    rows: [
      { label: "North", share: 46 },
      { label: "West", share: 28 },
      { label: "Central", share: 26 },
    ],
  },
};

const LANE_ORDER = ["animation", "caption", "audio", "narration", "transition"] as const;

export interface FrameEventView {
  id: string;
  kind: TimelineEvent["kind"];
  start: number;
  end: number;
  startSegmentId: string;
  crossSegmentLinks: readonly string[];
  fromSegmentId?: string;
  toSegmentId?: string;
  label: string;
}

export interface FrameView {
  frame: number;
  timecode: string;
  inRange: boolean;
  fps: number;
  duration: number;
  projectId: string;
  title: string;
  segment: {
    id: string;
    sceneId: string;
    title: string;
    start: number;
    end: number;
    index: number;
  } | null;
  events: FrameEventView[];
  svg: string;
}

export function renderSvg(project: TimelineProject, frame: number): string {
  return describeFrame(project, frame).svg;
}

export function describeFrame(project: TimelineProject, frame: number): FrameView {
  const inRange = isWholeFrame(frame) && frame < project.duration;
  const active = isWholeFrame(frame)
    ? activeAtFrame(project, frame)
    : { frame, segment: undefined, events: [] as readonly TimelineEvent[] };
  const segment = active.segment;
  const index = segment
    ? project.segments.findIndex((item) => item.id === segment.id)
    : -1;
  const events = active.events.map(toEventView);
  const view: FrameView = {
    frame,
    timecode: clock(project, frame),
    inRange,
    fps: project.fps,
    duration: project.duration,
    projectId: project.id,
    title: project.title,
    segment: segment
      ? {
          id: segment.id,
          sceneId: segment.sceneId,
          title: segment.title,
          start: segment.start,
          end: segment.end,
          index,
        }
      : null,
    events,
    svg: "",
  };
  view.svg = svgDocument(project, view, active.events);
  return view;
}

function svgDocument(
  project: TimelineProject,
  view: FrameView,
  active: readonly TimelineEvent[],
): string {
  const scene = view.segment?.sceneId ?? "none";
  const segment = view.segment?.id ?? "none";
  const eventIds = view.events.map((event) => event.id).join(",");
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img">`,
    `<title>${esc(view.title)}</title>`,
    `<desc>frame ${view.frame} scene ${scene} segment ${segment} events ${eventIds}</desc>`,
    rect(0, 0, WIDTH, HEIGHT, COLOR.bg),
    renderHeader(view),
    renderChapters(project, view),
    renderStage(project, view, active),
    renderDock(project, view),
    `</svg>`,
  ];
  return parts.join("");
}

function renderHeader(view: FrameView): string {
  const frameWidth = String(Math.max(view.duration - 1, 0)).length;
  const frameText = `${String(Math.max(view.frame, 0)).padStart(frameWidth, "0")} / ${view.duration}`;
  return [
    text(32, 42, "DATA EXPLAINER", `fill="${COLOR.accent}" font-family="${SANS}" font-size="12" letter-spacing="2.4"`),
    text(32, 68, view.title, `fill="${COLOR.ink}" font-family="${SERIF}" font-size="28"`),
    text(1248, 42, view.timecode, `fill="${COLOR.ink}" font-family="${SANS}" font-size="16" text-anchor="end"`),
    text(1248, 66, `frame ${frameText}   ·   ${view.fps} fps`, `fill="${COLOR.muted}" font-family="${SANS}" font-size="13" text-anchor="end"`),
    `<line x1="32" y1="84" x2="1248" y2="84" stroke="${COLOR.line}" stroke-width="1"/>`,
  ].join("");
}

function renderChapters(project: TimelineProject, view: FrameView): string {
  const parts = [
    rect(32, 100, 286, 448, COLOR.panel, `rx="16"`),
    text(52, 132, "CHAPTERS", `fill="${COLOR.faint}" font-family="${SANS}" font-size="11" letter-spacing="1.8"`),
  ];
  project.segments.forEach((segment, index) => {
    const y = 152 + index * 92;
    const current = view.segment?.id === segment.id;
    parts.push(
      rect(48, y, 254, 80, current ? COLOR.panelHot : "#141922", `rx="12"`),
    );
    if (current) {
      parts.push(rect(48, y, 4, 80, COLOR.accent));
    }
    parts.push(
      text(68, y + 28, `${pad(index + 1, 2)}  ${segment.title}`, `fill="${current ? COLOR.ink : COLOR.muted}" font-family="${SERIF}" font-size="18"`),
      text(68, y + 50, `SC ${segment.sceneId}`, `fill="${COLOR.faint}" font-family="${SANS}" font-size="12"`),
      text(68, y + 68, `SG ${segment.id}   [${segment.start}, ${segment.end})`, `fill="${COLOR.faint}" font-family="${SANS}" font-size="12"`),
    );
  });
  return parts.join("");
}

function renderStage(
  project: TimelineProject,
  view: FrameView,
  active: readonly TimelineEvent[],
): string {
  const parts = [rect(334, 100, 914, 448, COLOR.panel, `rx="16"`)];
  if (!view.segment) {
    parts.push(
      text(362, 220, "Outside the project", `fill="${COLOR.ink}" font-family="${SERIF}" font-size="42"`),
      text(362, 258, "This frame is not in [0, duration).", `fill="${COLOR.muted}" font-family="${SANS}" font-size="16"`),
    );
    return parts.join("");
  }

  const chapter = `${pad(view.segment.index + 1, 2)} / ${pad(project.segments.length, 2)}`;
  const meta = `SC ${view.segment.sceneId}    SG ${view.segment.id}    [${view.segment.start}, ${view.segment.end})`;
  parts.push(
    text(362, 142, chapter, `fill="${COLOR.accent}" font-family="${SANS}" font-size="13" letter-spacing="1.4"`),
    text(362, 168, meta, `fill="${COLOR.muted}" font-family="${SANS}" font-size="14"`),
    text(362, 222, view.segment.title, `fill="${COLOR.ink}" font-family="${SERIF}" font-size="48"`),
  );

  const narration = active.find((event) => event.kind === "narration");
  if (narration && narration.kind === "narration") {
    parts.push(
      text(362, 258, `VO  ${clip(narration.payload.text, 78)}`, `fill="${COLOR.blue}" font-family="${SERIF}" font-size="18" font-style="italic"`),
    );
  }

  parts.push(renderTransitionLine(active, view.frame));
  parts.push(renderCards(active, view.frame));
  parts.push(renderPills(active));
  parts.push(renderCaption(active));
  parts.push(renderTransitionChrome(active, view.frame));
  return parts.join("");
}

function renderCards(active: readonly TimelineEvent[], frame: number): string {
  const animations = active.filter((event) => event.kind === "animation");
  return animations
    .map((event, index) => {
      if (event.kind !== "animation") {
        return "";
      }
      const x = 362 + index * 300;
      const t = smoothstep(progress(frame, event.start, event.end));
      const card = CARDS[event.payload.targetId];
      const body = card
        ? renderKnownCard(card, t, x + 22)
        : [
            text(x + 22, 348, event.payload.targetId, `fill="${COLOR.ink}" font-family="${SANS}" font-size="18"`),
            text(x + 22, 376, event.payload.preset, `fill="${COLOR.muted}" font-family="${SANS}" font-size="14"`),
          ].join("");
      return [
        `<g opacity="${(0.45 + 0.55 * t).toFixed(3)}" transform="translate(0 ${((1 - t) * 8).toFixed(1)})">`,
        rect(x, 276, 280, 140, "#121722", `rx="14" stroke="${COLOR.line}" stroke-width="1"`),
        body,
        `</g>`,
      ].join("");
    })
    .join("");
}

function renderKnownCard(card: MetricCard | BarsCard, t: number, x: number): string {
  if (card.kind === "metric") {
    const shown = (card.value * t).toFixed(card.decimals);
    return [
      text(x, 308, card.eyebrow.toUpperCase(), `fill="${COLOR.muted}" font-family="${SANS}" font-size="12" letter-spacing="1.2"`),
      text(x, 356, `${card.prefix}${shown}${card.suffix}`, `fill="${COLOR.ink}" font-family="${SERIF}" font-size="40"`),
      text(x, 388, `${card.delta}  ${card.note}`, `fill="${COLOR.mint}" font-family="${SANS}" font-size="14"`),
    ].join("");
  }
  const rows = card.rows
    .map((row, index) => {
      const y = 336 + index * 24;
      const width = Math.max(2, (row.share / 100) * 120 * t);
      return [
        text(x, y, row.label, `fill="${COLOR.ink}" font-family="${SANS}" font-size="13"`),
        text(x + 210, y, `${row.share}%`, `fill="${COLOR.muted}" font-family="${SANS}" font-size="13" text-anchor="end"`),
        rect(x + 78, y - 8, width, 5, COLOR.accent, `rx="2"`),
      ].join("");
    })
    .join("");
  return [
    text(x, 308, card.eyebrow.toUpperCase(), `fill="${COLOR.muted}" font-family="${SANS}" font-size="12" letter-spacing="1.2"`),
    rows,
  ].join("");
}

function renderPills(active: readonly TimelineEvent[]): string {
  const shown = active.slice(0, 4);
  return shown
    .map((event, index) => {
      const x = 362 + index * 176;
      return [
        rect(x, 432, 166, 26, "#121722", `rx="13"`),
        text(x + 12, 449, event.id, `fill="${laneColor(event.kind)}" font-family="${SANS}" font-size="12"`),
      ].join("");
    })
    .join("");
}

function renderCaption(active: readonly TimelineEvent[]): string {
  const captions = active.filter((event) => event.kind === "caption");
  if (captions.length === 0) {
    return "";
  }
  const line = captions
    .map((event) => (event.kind === "caption" ? event.payload.text : ""))
    .filter((text) => text.length > 0)
    .join("  ");
  return [
    rect(354, 472, 874, 32, "#121722", `rx="8"`),
    text(370, 493, clip(line, 90), `fill="${COLOR.ink}" font-family="${SANS}" font-size="15"`),
  ].join("");
}

function renderTransitionLine(active: readonly TimelineEvent[], frame: number): string {
  const parts: string[] = [];
  for (const event of active) {
    if (event.kind !== "transition" || !event.transition) {
      continue;
    }
    const edge = 362 + progress(frame, event.start, event.end) * 850;
    parts.push(
      `<line x1="${n(edge)}" y1="276" x2="${n(edge)}" y2="420" stroke="${COLOR.coral}" stroke-width="2"/>`,
    );
  }
  return parts.join("");
}

function renderTransitionChrome(active: readonly TimelineEvent[], frame: number): string {
  const parts: string[] = [];
  for (const event of active) {
    if (event.kind !== "transition") {
      continue;
    }
    const t = progress(frame, event.start, event.end);
    if (!event.transition && event.payload.style === "fade") {
      const opacity = ((1 - t) * 0.42).toFixed(3);
      parts.push(
        rect(334, 100, 914, 448, COLOR.black, `opacity="${opacity}" rx="16"`),
        rect(1040, 128, 172, 28, "#121722", `rx="8"`),
        text(1126, 147, event.id, `fill="${COLOR.accent}" font-family="${SANS}" font-size="12" text-anchor="middle"`),
      );
      continue;
    }
    if (event.transition) {
      const label = `${event.transition.fromSegmentId} → ${event.transition.toSegmentId}`;
      parts.push(
        rect(900, 128, 312, 28, "#121722", `rx="8"`),
        text(1056, 147, label, `fill="${COLOR.coral}" font-family="${SANS}" font-size="13" text-anchor="middle"`),
      );
    }
  }
  return parts.join("");
}

function renderDock(project: TimelineProject, view: FrameView): string {
  const x = 32;
  const y = 560;
  const width = 1216;
  const height = 148;
  const labelWidth = 96;
  const barX = x + labelWidth;
  const barWidth = width - labelWidth;
  const parts = [
    rect(x, y, width, height, COLOR.panel, `rx="16"`),
    text(x + 16, y + 24, "TIMELINE", `fill="${COLOR.faint}" font-family="${SANS}" font-size="11" letter-spacing="1.8"`),
  ];
  project.segments.forEach((segment, index) => {
    const segX = barX + (segment.start / project.duration) * barWidth;
    const segW = ((segment.end - segment.start) / project.duration) * barWidth;
    const current = view.segment?.id === segment.id;
    parts.push(
      rect(segX + 1, y + 36, Math.max(0, segW - 2), 18, current ? COLOR.accent : "#2a3142", `rx="4"`),
    );
    const title = segW > 118 ? segment.title : pad(index + 1, 2);
    const titleColor = current && segW > 118 ? COLOR.black : COLOR.ink;
    parts.push(
      `<clipPath id="seg-clip-${index}"><rect x="${n(segX)}" y="${n(y + 36)}" width="${n(Math.max(0, segW))}" height="18"/></clipPath>`,
      `<text x="${n(segX + 8)}" y="${n(y + 49)}" clip-path="url(#seg-clip-${index})" fill="${titleColor}" font-family="${SANS}" font-size="11">${esc(title)}</text>`,
    );
  });

  LANE_ORDER.forEach((kind, lane) => {
    const barY = y + 66 + lane * 15;
    parts.push(
      text(x + 16, barY + 8, kind, `fill="${COLOR.faint}" font-family="${SANS}" font-size="10"`),
    );
    for (const event of project.events) {
      if (event.kind !== kind) {
        continue;
      }
      const eventX = barX + (event.start / project.duration) * barWidth;
      const eventW = Math.max(2, ((event.end - event.start) / project.duration) * barWidth - 1);
      const hot = view.events.some((item) => item.id === event.id);
      parts.push(rect(eventX, barY, eventW, 8, laneColor(kind), `opacity="${hot ? "1" : "0.35"}" rx="2"`));
    }
  });

  if (isWholeFrame(view.frame) && project.duration > 0) {
    const head = barX + (Math.min(view.frame, project.duration) / project.duration) * barWidth;
    parts.push(`<line x1="${n(head)}" y1="${y + 32}" x2="${n(head)}" y2="${y + 140}" stroke="${COLOR.ink}" stroke-width="1.5"/>`);
  }
  return parts.join("");
}

function toEventView(event: TimelineEvent): FrameEventView {
  const view: FrameEventView = {
    id: event.id,
    kind: event.kind,
    start: event.start,
    end: event.end,
    startSegmentId: event.startSegmentId,
    crossSegmentLinks: event.crossSegmentLinks,
    label: eventLabel(event),
  };
  if (event.kind === "transition" && event.transition) {
    view.fromSegmentId = event.transition.fromSegmentId;
    view.toSegmentId = event.transition.toSegmentId;
  }
  return view;
}

function eventLabel(event: TimelineEvent): string {
  switch (event.kind) {
    case "animation":
      return `${event.payload.preset} · ${event.payload.targetId}`;
    case "caption":
      return event.payload.text;
    case "audio":
      return `${event.payload.role} · ${event.payload.assetId}`;
    case "narration":
      return "Voiceover";
    case "transition":
      return event.transition
        ? `${event.payload.style} ${event.transition.fromSegmentId} → ${event.transition.toSegmentId}`
        : event.payload.style;
  }
}

function clock(project: TimelineProject, frame: number): string {
  if (!isWholeFrame(frame) || !Number.isSafeInteger(project.fps) || project.fps <= 0) {
    return "--:--:--:--";
  }
  return formatTimecode(frame, project.fps);
}

function isWholeFrame(frame: number): boolean {
  return Number.isSafeInteger(frame) && frame >= 0;
}

function progress(frame: number, start: number, end: number): number {
  if (end <= start) {
    return 0;
  }
  return clamp((frame - start) / (end - start), 0, 1);
}

function smoothstep(t: number): number {
  const clamped = clamp(t, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function laneColor(kind: TimelineEvent["kind"]): string {
  switch (kind) {
    case "animation":
      return COLOR.accent;
    case "caption":
      return COLOR.ink;
    case "audio":
      return COLOR.mint;
    case "narration":
      return COLOR.blue;
    case "transition":
      return COLOR.coral;
  }
}

function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  extra = "",
): string {
  const attrs = extra.length > 0 ? ` ${extra}` : "";
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}" fill="${fill}"${attrs}/>`;
}

function text(x: number, y: number, content: string, attrs: string): string {
  return `<text x="${n(x)}" y="${n(y)}" ${attrs}>${esc(content)}</text>`;
}

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function n(value: number): string {
  if (!Number.isFinite(value)) {
    return "0";
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

function clip(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, Math.max(0, max - 1))}…`;
}
