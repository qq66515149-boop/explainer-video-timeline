import http from "node:http";
import { describeFrame } from "./render-svg.js";
import { timeline } from "./timeline.js";

const host = "127.0.0.1";
const parsed = Number(process.env.PORT ?? 4173);
const port = Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : 4173;

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${host}:${port}`);
  if (request.method !== "GET") {
    response.writeHead(405, { allow: "GET" }).end("Method not allowed");
    return;
  }
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  if (url.pathname === "/") {
    response.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(page());
    return;
  }
  if (url.pathname === "/api/frame") {
    const frame = Number(url.searchParams.get("n") ?? "0");
    const body = JSON.stringify(describeFrame(timeline, Number.isFinite(frame) ? frame : 0));
    response.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=3600",
    });
    response.end(body);
    return;
  }
  response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use. Set PORT to a free port and run the preview again.`);
    process.exitCode = 1;
    return;
  }
  console.error(error);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log(`Preview ready at http://${host}:${port}`);
  console.log(`${timeline.title} · ${timeline.duration} frames · ${timeline.fps} fps`);
});

function page(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(timeline.title)}</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; background: #0c0e13; color: #f4f0e6; font: 15px/1.45 "Liberation Sans", "DejaVu Sans", sans-serif; }
    main { max-width: 1280px; margin: 0 auto; padding: 28px 20px 48px; }
    h1 { margin: 0 0 6px; font-size: 22px; font-weight: 500; }
    .lede { margin: 0 0 18px; color: #9aa3b2; max-width: 70ch; }
    #stage { background: #10131a; border-radius: 12px; overflow: hidden; }
    #stage svg { width: 100%; height: auto; display: block; }
    .transport { display: flex; gap: 10px; align-items: center; margin-top: 14px; }
    button, input { font: inherit; }
    button { background: #f0b429; color: #1a1406; border: 0; border-radius: 999px; padding: 8px 16px; cursor: pointer; }
    button.secondary { background: #232a38; color: #f4f0e6; }
    input[type="range"] { flex: 1; accent-color: #f0b429; }
    .readout { margin-top: 10px; color: #c8c2b4; font-variant-numeric: tabular-nums; }
    .readout strong { color: #f4f0e6; font-weight: 560; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(timeline.title)}</h1>
    <p class="lede">Absolute frames at ${timeline.fps} fps. A boundary frame belongs to the segment that starts there. Space plays, and the arrow keys step one frame.</p>
    <div id="stage" aria-live="polite"></div>
    <div class="transport">
      <button id="play" type="button">Play</button>
      <button id="prev" class="secondary" type="button" aria-label="Previous frame">−</button>
      <input id="scrub" type="range" min="0" max="${timeline.duration - 1}" value="0" aria-label="Frame">
      <button id="next" class="secondary" type="button" aria-label="Next frame">+</button>
    </div>
    <p class="readout" id="readout"></p>
  </main>
  <script>
    const duration = ${timeline.duration};
    const fps = ${timeline.fps};
    const stage = document.querySelector("#stage");
    const scrub = document.querySelector("#scrub");
    const play = document.querySelector("#play");
    const readout = document.querySelector("#readout");
    let frame = 0;
    let playing = false;
    let timer = 0;
    let token = 0;

    async function show(next) {
      const clamped = Math.min(duration - 1, Math.max(0, next));
      frame = clamped;
      const mine = ++token;
      const response = await fetch("/api/frame?n=" + clamped);
      const data = await response.json();
      if (mine !== token) return;
      stage.innerHTML = data.svg;
      scrub.value = String(clamped);
      const segment = data.segment ? data.segment.title + " · " + data.segment.sceneId + " / " + data.segment.id : "outside";
      const events = data.events.map((event) => event.id).join(", ") || "none";
      readout.innerHTML = "<strong>" + data.timecode + "</strong> · frame " + data.frame + " · " + segment + "<br>EV " + events;
    }

    async function tick() {
      if (!playing) return;
      await show(frame + 1 >= duration ? 0 : frame + 1);
      if (!playing) return;
      timer = window.setTimeout(tick, 1000 / fps);
    }

    play.addEventListener("click", () => {
      playing = !playing;
      play.textContent = playing ? "Pause" : "Play";
      window.clearTimeout(timer);
      if (playing) tick();
    });
    document.querySelector("#prev").addEventListener("click", () => show(frame - 1));
    document.querySelector("#next").addEventListener("click", () => show(frame + 1 >= duration ? 0 : frame + 1));
    scrub.addEventListener("input", () => {
      playing = false;
      play.textContent = "Play";
      window.clearTimeout(timer);
      show(Number(scrub.value));
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === " ") {
        event.preventDefault();
        play.click();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        show(frame + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        show(frame - 1);
      }
    });
    show(0);
  </script>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
