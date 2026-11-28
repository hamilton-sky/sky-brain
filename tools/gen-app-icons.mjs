// Draws sky-brain's home-screen icons and iOS launch screens (D51) into apps/web/public/app/.
// A brain made of stars on the Constellation Night sky, coloured by memory layer as on the
// sign-in page: About me (gold) at the centre, Board (teal) at the front, Inbox (violet) deep
// inside, Notebooks (blue) across the rest. Deterministic: the same run draws the same files.
// Run with `NODE_PATH=$(npm root -g) node tools/gen-app-icons.mjs` after changing the look; it
// needs a global Playwright with Chromium and ImageMagick's `convert`.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

// Playwright is not a repo dependency; the machine's global install is used.
const { chromium } = createRequire(import.meta.url)("playwright");
const out = fileURLToPath(new URL("../apps/web/public/app/", import.meta.url));

// Night colours from apps/web/src/theme.css (dark).
const C = {
  top: "#03040c",
  mid: "#0a0d26",
  low: "#161a44",
  line: "rgba(170,188,255,0.34)",
  core: "#f3c677",
  work: "#5fd3c4",
  short: "#b3a6ff",
  long: "#86a8ff",
};

// A small seeded random, so the stars sit in the same places every run.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// The brain's side view in a 100 x 100 box: cerebrum, cerebellum and stem.
function inBrain(x, y) {
  const e = (cx, cy, rx, ry) =>
    ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const cerebrum = e(50, 45, 38, 28) && !(y > 62 && x > 52 && x < 74);
  const cerebellum = e(66, 69, 15, 9);
  const stem = x > 54 && x < 62 && y > 62 && y < 84;
  return cerebrum || cerebellum || stem;
}

function layerOf(x, y) {
  const d = Math.hypot(x - 50, y - 46);
  if (d < 7) return "core";
  if (x < 33) return "work";
  if (d < 20) return "short";
  return "long";
}

function stars() {
  const rand = rng(7);
  const pts = [{ x: 50, y: 46, layer: "core", r: 3.4 }];
  let tries = 0;
  while (pts.length < 58 && tries < 20000) {
    tries++;
    const x = 10 + rand() * 80;
    const y = 15 + rand() * 72;
    if (!inBrain(x, y)) continue;
    if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < 7.2)) continue;
    pts.push({ x, y, layer: layerOf(x, y), r: 1 + rand() * 1.1 });
  }
  const lines = [];
  for (let i = 0; i < pts.length; i++) {
    const near = pts
      .map((p, j) => ({ j, d: Math.hypot(p.x - pts[i].x, p.y - pts[i].y) }))
      .filter((n) => n.j > i && n.d < 12.5)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const n of near) lines.push([pts[i], pts[n.j]]);
  }
  return { pts, lines };
}

/** The brain as SVG content in a 100 x 100 box, scaled by `scale` about the centre. */
function brainSvg(scale) {
  const { pts, lines } = stars();
  const t = `translate(50 50) scale(${scale}) translate(-50 -50)`;
  const ln = lines
    .map(
      ([a, b]) =>
        `<line x1="${a.x.toFixed(2)}" y1="${a.y.toFixed(2)}" x2="${b.x.toFixed(2)}" y2="${b.y.toFixed(2)}"/>`,
    )
    .join("");
  const dots = pts
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${p.r.toFixed(2)}" fill="${C[p.layer]}"/>`,
    )
    .join("");
  return `<g transform="${t}">
  <circle cx="50" cy="46" r="11" fill="url(#halo)"/>
  <g stroke="${C.line}" stroke-width="0.45" stroke-linecap="round">${ln}</g>
  <g>${dots}</g>
</g>`;
}

function iconSvg({ scale, rounded }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
  <radialGradient id="sky" cx="50%" cy="38%" r="75%">
    <stop offset="0" stop-color="${C.low}"/><stop offset="0.55" stop-color="${C.mid}"/><stop offset="1" stop-color="${C.top}"/>
  </radialGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="${C.core}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.core}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="100" height="100" ${rounded ? 'rx="22"' : ""} fill="url(#sky)"/>
${brainSvg(scale)}
</svg>`;
}

// Launch screens for iPhones (CSS width x height at device pixel ratio), portrait.
const SCREENS = [
  [440, 956, 3],
  [402, 874, 3],
  [430, 932, 3],
  [393, 852, 3],
  [428, 926, 3],
  [390, 844, 3],
  [375, 812, 3],
  [414, 896, 2],
  [375, 667, 2],
];

function splashHtml(w) {
  const size = Math.round(w * 0.46);
  return `<!doctype html><html><body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(ellipse 80% 45% at 50% 40%, ${C.low}, ${C.mid} 55%, ${C.top});font-family:-apple-system,system-ui,sans-serif">
<div style="width:${size}px;height:${size}px">${iconSvg({ scale: 1, rounded: false }).replace(/<rect[^>]*\/>/, "")}</div>
<div style="font-size:${Math.round(w * 0.085)}px;letter-spacing:-0.02em;color:#eef1ff"><span style="font-weight:300">sky</span><span style="font-weight:750;color:#b9c6ff">brain</span></div>
</body></html>`.replace("<svg ", `<svg width="${size}" height="${size}" `);
}

async function shot(page, html, w, h, dpr, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html);
  await page.screenshot({ path: out + file });
  // 256 colours with dithering: the night gradient stays smooth at a tenth of the size.
  execFileSync("convert", [
    out + file,
    "-dither",
    "FloydSteinberg",
    "-colors",
    "256",
    "-define",
    "png:compression-level=9",
    out + file,
  ]);
  void dpr;
}

await mkdir(out, { recursive: true });
// The favicon keeps its rounded corners; home-screen icons are square, the system rounds them.
await writeFile(out + "../icon.svg", iconSvg({ scale: 1.05, rounded: true }));
const browser = await chromium.launch();
const iconPage = (px) =>
  `<!doctype html><html><body style="margin:0">${iconSvg(px).replace("<svg ", '<svg width="100%" height="100%" ')}</body></html>`;
for (const [file, px, scale] of [
  ["icon-192.png", 192, 0.98],
  ["icon-512.png", 512, 0.98],
  ["apple-touch-icon.png", 180, 0.96],
  // Android crops maskable icons to a circle: keep the brain inside the middle 80%.
  ["icon-maskable-512.png", 512, 0.78],
]) {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  await shot(page, iconPage({ scale, rounded: false }), px, px, 1, file);
  await page.close();
}
for (const [w, h, dpr] of SCREENS) {
  const page = await browser.newPage({ deviceScaleFactor: dpr });
  await shot(
    page,
    splashHtml(w),
    w,
    h,
    dpr,
    `splash-${w * dpr}x${h * dpr}.png`,
  );
  await page.close();
}
await browser.close();

// The <link> tags for index.html and the sign-in pages, printed for copying.
for (const [w, h, dpr] of SCREENS) {
  console.log(
    `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" href="/app/splash-${w * dpr}x${h * dpr}.png" />`,
  );
}
