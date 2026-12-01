// What the brain view draws over the split star brain (brain.js calls it every frame, through
// canvas.skyBrainOverlay): each part's name and count, a moving arc between two parts when an
// item links them, and arrows for the flows carrying something now (D66), or every flow with
// Connections on. Rings are Focus mode's only (D62).
import type { Key } from "../i18n/index.ts";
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
  /** Each flow's label, by its place in FLOWS (`flow.<i>` in the person's language). */
  flowLabels: string[];
  link: [Part, Part] | null;
  still: boolean;
  /** Draw every flow between the parts (the Connections button). */
  flows: boolean;
  /** Otherwise only the flows carrying something now (liveFlows.ts): place in FLOWS, label. */
  live: { i: number; count: number; text: string }[];
}

/** How things move between the parts: the brain model's processes, drawn as arrows, with the
 * catalog keys for what each one is (`label`) and what it carries now (`live`). */
export const FLOWS: { from: Part; to: Part; label: Key; live: Key }[] = [
  { from: "core", to: "work", label: "flow.0", live: "flowLive.0" },
  { from: "long", to: "work", label: "flow.1", live: "flowLive.1" },
  { from: "work", to: "short", label: "flow.2", live: "flowLive.2" },
  { from: "short", to: "long", label: "flow.3", live: "flowLive.3" },
  { from: "short", to: "core", label: "flow.4", live: "flowLive.4" },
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

/** Which flows to draw: all of them (Connections on, numbered) or only the live ones. */
function shown(s: OverlayState, small: boolean) {
  if (s.flows) {
    return FLOWS.map((_, i) => ({
      i,
      text: small ? String(i + 1) : `${i + 1}  ${s.flowLabels[i] ?? ""}`,
    }));
  }
  return s.live.map((l) => ({
    i: l.i,
    text: small ? String(l.count) : l.text,
  }));
}

/** Each shown flow as a curved arrow with signals running along it and its label at the bend. */
function flows(
  ctx: CanvasRenderingContext2D,
  f: OverlayFrame,
  s: OverlayState,
) {
  const small = ctx.canvas.clientWidth < 600;
  const list = shown(s, small);
  if (list.length === 0) return;
  const all = Object.values(f.centers);
  const mid = {
    x: all.reduce((n, c) => n + c.x, 0) / Math.max(1, all.length),
    y: all.reduce((n, c) => n + c.y, 0) / Math.max(1, all.length),
  };
  for (const { i, text } of list) {
    const fl = FLOWS[i]!;
    const a = f.centers[fl.from];
    const b = f.centers[fl.to];
    if (!a || !b) continue;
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
    const lp = at(0.5);
    ctx.font = `600 ${small ? 11 : 12}px Inter, system-ui, sans-serif`;
    const w = Math.max(20, ctx.measureText(text).width + 12);
    const x = Math.min(
      ctx.canvas.clientWidth - w / 2 - 4,
      Math.max(w / 2 + 4, lp.x),
    );
    ctx.globalAlpha = f.split;
    ctx.textAlign = "center";
    pill(ctx, text, x, lp.y, w, "#eef0ff");
  }
}

/** A label on a dark rounded pill, centred on (x, y), so it reads over stars and other labels. */
export function pill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  color: string,
) {
  ctx.fillStyle = "rgba(10, 14, 40, 0.8)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 10, w, 20, 10);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 4);
}

/** The function to hang on the canvas as `skyBrainOverlay`; reads the latest state each frame. */
export function makeOverlay(state: () => OverlayState) {
  return (ctx: CanvasRenderingContext2D, f: OverlayFrame) => {
    if (f.split <= 0.3) return;
    const s = state();
    flows(ctx, f, s);
    link(ctx, f, s);
    labels(ctx, f, s);
  };
}
