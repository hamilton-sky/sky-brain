// Small helpers for the Focus drawing: seeded randomness, colours with alpha, and labels that fit.

/** The same random numbers every frame, so stars stay put. */
export function seeded(n: number): () => number {
  let s = n * 9301 + 49297;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function rgba(hex: string, a: number): string {
  const v = hex.trim();
  if (!v.startsWith("#") || v.length !== 7) return v;
  const n = parseInt(v.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

/** Splits text into at most `max` lines no wider than `w`, the last cut with "…" if it runs over. */
function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  w: number,
  max = 2,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= w || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  const out = lines.slice(0, max);
  const cut = lines.length > max;
  const last = out.length - 1;
  let end = out[last] ?? "";
  if (cut || ctx.measureText(end).width > w) {
    while (end.length > 1 && ctx.measureText(`${end}…`).width > w) {
      end = end.slice(0, -1);
    }
    out[last] = `${end.trimEnd()}…`;
  }
  return out;
}

interface Label {
  text: string;
  /** The muted line under the name ("4 tasks"). */
  sub: string;
  x: number;
  y: number;
  /** Grows upwards from y (a label above its cluster). */
  up: boolean;
  color: string;
}

/**
 * Draws cluster names so they never run into each other or off the canvas. Two names on the
 * same row share it: each takes its half, aligned towards the other, wraps to two lines and is
 * cut after. A name alone on its row is centred and may use the whole width.
 */
export function drawLabels(
  ctx: CanvasRenderingContext2D,
  labels: Label[],
  W: number,
  size: number,
  font: string,
  muted: string,
) {
  const lh = size + 3;
  labels.forEach((l, i) => {
    const mate = labels.find(
      (o, j) => j !== i && Math.abs(o.y - l.y) < lh * 2.5,
    );
    ctx.font = `600 ${size}px ${font}`;
    let x = l.x;
    let room = W - 16;
    ctx.textAlign = "center";
    if (mate) {
      const mid = (l.x + mate.x) / 2;
      const left = l.x < mate.x;
      x = left ? mid - 6 : mid + 6;
      room = Math.min(170, left ? x - 8 : W - 8 - x);
      ctx.textAlign = left ? "right" : "left";
    }
    const lines = fitLines(ctx, l.text, Math.max(60, room));
    if (!mate) {
      const w = Math.max(...lines.map((s) => ctx.measureText(s).width));
      x = Math.min(W - w / 2 - 6, Math.max(w / 2 + 6, x));
    }
    const top = l.up ? l.y - (lines.length - 1) * lh : l.y;
    ctx.fillStyle = l.color;
    lines.forEach((s, k) => ctx.fillText(s, x, top + k * lh));
    ctx.fillStyle = muted;
    ctx.font = `400 12px ${font}`;
    ctx.fillText(l.sub, x, top + (lines.length - 1) * lh + 16);
  });
  ctx.textAlign = "center";
}
