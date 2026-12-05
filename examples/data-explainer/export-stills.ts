import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderSvg } from "./render-svg.js";
import { timeline } from "./timeline.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "dist", "stills");

const requested = process.argv
  .slice(2)
  .map((value) => Number(value))
  .filter((value) => Number.isInteger(value));

const frames = requested.length > 0 ? requested : [0, 24, 90, 141, 149, 150, 161, 180, 220];

await mkdir(outDir, { recursive: true });

const figures: string[] = [];
for (const frame of frames) {
  const svg = renderSvg(timeline, frame);
  const name = `frame-${String(frame).padStart(4, "0")}.svg`;
  const file = path.join(outDir, name);
  await writeFile(file, `<?xml version="1.0" encoding="UTF-8"?>\n${svg}\n`);
  figures.push(`<figure><figcaption>Frame ${frame}</figcaption>${svg}</figure>`);
  console.log(file);
}

const sheet = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${timeline.title} stills</title>
  <style>
    body { margin: 0; background: #0c0e13; color: #f4f0e6; font: 15px/1.4 "Liberation Sans", sans-serif; }
    main { max-width: 1100px; margin: 0 auto; padding: 32px 20px 64px; }
    h1 { font-weight: 500; font-size: 28px; }
    p { color: #9aa3b2; max-width: 62ch; }
    figure { margin: 28px 0; }
    figcaption { margin-bottom: 8px; color: #f0b429; letter-spacing: 0.04em; }
    svg { width: 100%; height: auto; display: block; border-radius: 12px; }
  </style>
</head>
<body>
  <main>
    <h1>${timeline.title}</h1>
    <p>Still frames from the sample timeline. Ranges are half-open, so frame 150 is the first frame of Regions while the wipe from Revenue is still active.</p>
    ${figures.join("\n")}
  </main>
</body>
</html>
`;

const sheetPath = path.join(outDir, "contact-sheet.html");
await writeFile(sheetPath, sheet);
console.log(sheetPath);
