// What the brain view draws over the split star brain (brain.js calls it every frame, through
// canvas.skyBrainOverlay): each part's name and count, a slow ring around a part with something
// waiting for the person, a moving arc between two parts when an item links them, turning rings
// around the picked part, and (Connections on) every way things flow between the parts.
import type { Part } from "./brainData.ts";

interface Centre {
  x: number;
  y: number;
  top: number;
  bottom: number;
}

/** What brain.js hands the overlay each frame. */
export interface OverlayFrame {
  centers: Partial<Record<Part, Centre>>;
  /** 0 together .. 1 fully split. */
  split: number;
  /** Milliseconds since the brain started. */
  time: number;
  colors: Record<Part, string>;
  text: string;
  signal: string;
  highlight: Part | null;
}

export interface OverlayState {
  labels: Record<Part, { name: string; count: string }>;
  waiting: Partial<Record<Part, boolean>>;
  link: [Part, Part] | null;
  still: boolean;
  /** Draw every flow between the parts (the Connections button). */
  flows: boolean;
}

/** How things move between the parts: the brain model's processes, drawn as arrows. */
export const FLOWS: { from: Part; to: Part; label: string }[] = [
  { from: "core", to: "work", label: "every agent reads it first" },
  { from: "long", to: "work", label: "context for each task" },
  { from: "work", to: "short", label: "lessons when a task ends" },
  { from: "short", to: "long", label: "kept, or Consolidator at night" },
  { from: "short", to: "core", label: "you keep facts about you" },
];

function labels(
  ctx: CanvasRenderingContext2D,
  f: OverlayFrame,
  s: OverlayState,
) {
  ctx.textAlign = "center";
  for (const [part, c] of Object.entries(f.centers) as [Part, Centre][]) {
    const below = part === "core" || part === "short";
    const y = below ? c.bottom + 24 : c.top - 22;
    const on = !f.highlight || f.highlight === part;
    ctx.globalAlpha = Math.min(1, (f.split - 0.3) / 0.5) * (on ? 1 : 0.45);
    ctx.font = "700 16px Inter, system-ui, sans-serif";
    ctx.fillStyle = f.colors[part];
    ctx.fillText(s.labels[part].name, c.x, y);
    ctx.font = "500 12px Inter, system-ui, sans-serif";
    ctx.fillStyle = f.text;
    ctx.fillText(s.labels[part].count, c.x, y + 16);
  }
}

function rings(
  ctx: CanvasRenderingContext2D,
  f: OverlayFrame,
  s: OverlayState,
) {
  for (const part of Object.keys(s.waiting) as Part[]) {
    const c = f.centers[part];
    if (!s.waiting[part] || !c) continue;
    const phase = s.still ? 0.4 : (f.time % 2200) / 2200;
    const r = Math.max(40, (c.bottom - c.top) * 0.6) * (0.85 + 0.35 * phase);
    ctx.globalAlpha = (1 - phase) * 0.55 * f.split;
    ctx.strokeStyle = f.colors[part];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

type Pt = { x: number; y: number };

/** A point along the quadratic curve a -> m -> b. */
function along(a: Pt, m: Pt, b: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * m.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * m.y + t * t * b.y,
  };
}

/** A dashed curve from one part to another, coloured from the first to the second, marching. */
function dashedCurve(
  ctx: CanvasRenderingContext2D,
  f: OverlayFrame,
  s: OverlayState,
  ends: [Part, Part],
  m: Pt,
  alpha: number,
) {
  const a = f.centers[ends[0]]!;
  const b = f.centers[ends[1]]!;
  const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  grad.addColorStop(0, f.colors[ends[0]]);
  grad.addColorStop(1, f.colors[ends[1]]);
  ctx.globalAlpha = alpha * f.split;
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = s.still ? 0 : -f.time * 0.03;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(m.x, m.y, b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function dot(ctx: CanvasRenderingContext2D, p: Pt, r: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
}

function link(ctx: CanvasRenderingContext2D, f: OverlayFrame, s: OverlayState) {
  if (!s.link) return;
  const a = f.centers[s.link[0]];
  const b = f.centers[s.link[1]];
  if (!a || !b) return;
  const m = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 70 };
  dashedCurve(ctx, f, s, s.link, m, 0.9);
  if (s.still) return;
  ctx.fillStyle = f.signal;
  dot(ctx, along(a, m, b, (f.time % 1600) / 1600), 3.5);
}

/** Two dashed rings turning opposite ways, with a star riding each, around the picked part. */
function picked(
  ctx: CanvasRenderingContext2D,
  f: OverlayFrame,
  s: OverlayState,
) {
  const c = f.highlight ? f.centers[f.highlight] : undefined;
  if (!c || !f.highlight) return;
  // Hug the part: never wider than a third of the screen, so the rings stay on it.
  const base = Math.min(
    ctx.canvas.clientWidth * 0.3,
    ctx.canvas.clientHeight * 0.22,
    Math.max(40, (c.bottom - c.top) * 0.5),
  );
  const turn = s.still ? 0 : f.time / 1000;
  ctx.strokeStyle = f.colors[f.highlight];
  ctx.fillStyle = f.colors[f.highlight];
  ctx.lineWidth = 1.5;
  [
    { r: base, dir: 1, dash: [4, 7] },
    { r: base * 1.18, dir: -1, dash: [14, 10] },
  ].forEach((ring, i) => {
    const a = turn * 0.6 * ring.dir;
    ctx.globalAlpha = (0.75 - i * 0.25) * f.split;
    ctx.setLineDash(ring.dash);
    ctx.lineDashOffset = -a * ring.r;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, ring.r, ring.r * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.95 * f.split;
    dot(
      ctx,
      {
        x: c.x + Math.cos(a + i * 2) * ring.r,
        y: c.y + Math.sin(a + i * 2) * ring.r * 0.82,
      },
      3,
    );
  });
}

/** Every flow as a curved arrow with signals running along it and its name at the bend. */
function flows(
  ctx: CanvasRenderingContext2D,
  f: OverlayFrame,
  s: OverlayState,
) {
  if (!s.flows) return;
  const all = Object.values(f.centers);
  const mid = {
    x: all.reduce((n, c) => n + c.x, 0) / Math.max(1, all.length),
    y: all.reduce((n, c) => n + c.y, 0) / Math.max(1, all.length),
  };
  const small = ctx.canvas.clientWidth < 600;
  FLOWS.forEach((fl, i) => {
    const a = f.centers[fl.from];
    const b = f.centers[fl.to];
    if (!a || !b) return;
    // Bend each arrow away from the middle of the brain, so the arrows do not cross the parts.
    const mx0 = (a.x + b.x) / 2;
    const my0 = (a.y + b.y) / 2;
    const ox = mx0 - mid.x;
    const oy = my0 - mid.y;
    const len = Math.hypot(ox, oy) || 1;
    const bend = 46 + (i % 2) * 14;
    const m = { x: mx0 + (ox / len) * bend, y: my0 + (oy / len) * bend };
    dashedCurve(ctx, f, s, [fl.from, fl.to], m, 0.8);
    const at = (t: number) => along(a, m, b, t);
    // The arrow head, just short of the target part.
    const tip = at(0.86);
    const back = at(0.8);
    const ang = Math.atan2(tip.y - back.y, tip.x - back.x);
    ctx.fillStyle = f.colors[fl.to];
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(
      tip.x - 9 * Math.cos(ang - 0.45),
      tip.y - 9 * Math.sin(ang - 0.45),
    );
    ctx.lineTo(
      tip.x - 9 * Math.cos(ang + 0.45),
      tip.y - 9 * Math.sin(ang + 0.45),
    );
    ctx.fill();
    if (!s.still) {
      for (const k of [0, 0.5]) {
        ctx.fillStyle = f.signal;
        dot(ctx, at(((f.time / 2200 + k + i * 0.17) % 1) * 0.86), 3);
      }
    }
    // The bend carries the flow's number (the panel lists them); wide screens add its name.
    const lp = at(0.5);
    const text = small ? String(i + 1) : `${i + 1}  ${fl.label}`;
    ctx.font = `600 ${small ? 11 : 12}px Inter, system-ui, sans-serif`;
    const w = Math.max(20, ctx.measureText(text).width + 12);
    const x = Math.min(
      ctx.canvas.clientWidth - w / 2 - 4,
      Math.max(w / 2 + 4, lp.x),
    );
    ctx.globalAlpha = 0.85 * f.split;
    ctx.fillStyle = "rgba(10, 14, 40, 0.78)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, lp.y - 10, w, 20, 10);
    ctx.fill();
    ctx.globalAlpha = f.split;
    ctx.fillStyle = "#eef0ff";
    ctx.textAlign = "center";
    ctx.fillText(text, x, lp.y + 4);
  });
}

/** The function to hang on the canvas as `skyBrainOverlay`; reads the latest state each frame. */
export function makeOverlay(state: () => OverlayState) {
  return (ctx: CanvasRenderingContext2D, f: OverlayFrame) => {
    if (f.split <= 0.3) return;
    const s = state();
    rings(ctx, f, s);
    picked(ctx, f, s);
    flows(ctx, f, s);
    link(ctx, f, s);
    labels(ctx, f, s);
  };
}
