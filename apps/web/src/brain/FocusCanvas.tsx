// The brain view's Focus mode drawing (BRAIN-MODEL.md part 8, D59), in the same star style as the
// split brain: the focused part in the middle with its stars gathered into clusters, its Keepers
// on the inner orbit, each hat as an arc on the outer orbit with its Workers, and the other three
// parts small in the corners. A Worker holding a task sends sparks into the part. Clicks on a
// Keeper, a Worker or a corner part are reported up; reduced motion keeps the orbits still.
import { useEffect, useRef } from "react";
import { PART_NAMES, PARTS, type Part } from "./brainData.ts";
import { isLive, type FocusScene } from "./focusModel.ts";

type Hit =
  | { kind: "agent"; id: string; x: number; y: number; r: number }
  | { kind: "part"; part: Part; x: number; y: number; r: number };

/** The same random numbers every frame, so stars stay put. */
function seeded(n: number): () => number {
  let s = n * 9301 + 49297;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function rgba(hex: string, a: number): string {
  const v = hex.trim();
  if (!v.startsWith("#") || v.length !== 7) return v;
  const n = parseInt(v.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

const LAYER_VAR: Record<Part, string> = {
  core: "--l-core",
  work: "--l-work",
  short: "--l-short",
  long: "--l-long",
};

export function FocusCanvas(props: {
  scene: FocusScene;
  onPickAgent: (id: string) => void;
  onPickPart: (part: Part) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef(props.scene);
  scene.current = props.scene;
  const hits = useRef<Hit[]>([]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let raf = 0;
    const sparks: {
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      born: number;
      hue: string;
    }[] = [];
    let lastSpark = 0;
    const css = (name: string) =>
      getComputedStyle(cv).getPropertyValue(name).trim() || "#9aa3d6";

    const resize = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width;
      H = r.height;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);

    const glow = (x: number, y: number, hue: string, r: number, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
      g.addColorStop(0, rgba(hue, a));
      g.addColorStop(0.35, rgba(hue, a * 0.5));
      g.addColorStop(1, rgba(hue, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 3, 0, 7);
      ctx.fill();
    };

    const frame = (now: number) => {
      const s = scene.current;
      const t = still ? 0 : now / 1000;
      const text = css("--pf-text");
      const muted = css("--pf-muted");
      const font = getComputedStyle(cv).fontFamily || "system-ui";
      ctx.clearRect(0, 0, W, H);
      hits.current = [];
      const m = Math.min(W, H);
      const phone = W < 600;
      const cx = W / 2;
      const cy = H * 0.52;
      const R = m * (phone ? 0.22 : 0.2);
      const col = css(LAYER_VAR[s.part]);
      ctx.textAlign = "center";

      // The other parts, small in the corners and still clickable.
      const others = PARTS.filter((p) => p !== s.part);
      const spots = phone
        ? [
            [0.12, 0.12],
            [0.5, 0.06],
            [0.88, 0.12],
          ]
        : [
            [0.1, 0.3],
            [0.9, 0.3],
            [0.9, 0.76],
          ];
      others.forEach((p, i) => {
        const [sx, sy] = spots[i]!;
        const x = sx! * W;
        const y = sy! * H;
        const r = m * 0.045;
        const rnd = seeded(i + 11);
        const pc = css(LAYER_VAR[p]);
        const n = Math.min(30, Math.max(6, s.counts[p]));
        let px = x;
        let py = y;
        for (let k = 0; k < n; k++) {
          const a = rnd() * 6.283;
          const d = Math.sqrt(rnd()) * r;
          const qx = x + Math.cos(a) * d;
          const qy = y + Math.sin(a) * d * 0.8;
          if (k % 3) {
            ctx.strokeStyle = rgba(pc, 0.3);
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(qx, qy);
            ctx.stroke();
          }
          ctx.fillStyle = rgba(pc, 0.8);
          ctx.beginPath();
          ctx.arc(qx, qy, 1.4, 0, 7);
          ctx.fill();
          px = qx;
          py = qy;
        }
        ctx.fillStyle = rgba(pc, 0.95);
        ctx.font = `600 12px ${font}`;
        const half = ctx.measureText(PART_NAMES[p]).width / 2 + 4;
        ctx.fillText(
          PART_NAMES[p],
          Math.min(W - half, Math.max(half, x)),
          y + r + 16,
        );
        hits.current.push({ kind: "part", part: p, x, y, r: r + 14 });
      });

      // The focused part's stars, gathered into clusters.
      const k = Math.max(1, s.clusters.length);
      const centre = (c: number) => {
        const a = -Math.PI / 2 + (c * Math.PI * 2) / k;
        return {
          x: cx + Math.cos(a) * R * (phone ? 0.62 : 0.52),
          y: cy + Math.sin(a) * R * (phone ? 0.62 : 0.52),
        };
      };
      const rnd = seeded(3);
      const spread = R * (phone ? 0.22 : 0.3);
      // Each cluster turns slowly around its centre (alternate ways), and every star also
      // drifts on a small orbit of its own, so the part reads as alive.
      const placed = s.stars.map((st) => {
        const c = centre(st.cluster);
        const spin = (st.cluster % 2 ? -1 : 1) * 0.18;
        const a = rnd() * 6.283 + t * spin;
        const d = Math.sqrt(rnd()) * spread;
        const wob = 2 + rnd() * 3;
        const wa = rnd() * 6.283 + t * (0.6 + rnd() * 0.8);
        return {
          x: c.x + Math.cos(a) * d + Math.cos(wa) * wob,
          y: c.y + Math.sin(a) * d * 0.85 + Math.sin(wa) * wob,
          hue: s.clusters[st.cluster]?.hue ?? col,
          tw: rnd() * 6.283,
          cluster: st.cluster,
        };
      });
      placed.forEach((p, i) => {
        const prev = placed
          .slice(0, i)
          .filter((q) => q.cluster === p.cluster)
          .sort(
            (a, b) =>
              (a.x - p.x) ** 2 +
              (a.y - p.y) ** 2 -
              ((b.x - p.x) ** 2 + (b.y - p.y) ** 2),
          )[0];
        if (prev) {
          ctx.strokeStyle = rgba(p.hue, 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
      });
      for (const p of placed) {
        const tw = still ? 1 : 0.6 + 0.4 * Math.sin(t * 2.5 + p.tw);
        ctx.fillStyle = rgba(p.hue, 0.95 * tw);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, 7);
        ctx.fill();
      }
      s.clusters.forEach((c, i) => {
        const at = centre(i);
        const dy = i === 0 ? -spread - 22 : spread + 14;
        ctx.fillStyle = c.hue;
        ctx.font = `600 ${phone ? 12 : 14}px ${font}`;
        ctx.fillText(c.label, at.x, at.y + dy);
        ctx.fillStyle = muted;
        ctx.font = `400 12px ${font}`;
        ctx.fillText(
          s.part === "work"
            ? `${c.count} tasks`
            : `${c.count} ${s.part === "short" ? "new" : "kept"}`,
          at.x,
          at.y + dy + 16,
        );
      });
      if (s.stars.length === 0) {
        ctx.fillStyle = muted;
        ctx.font = `400 13px ${font}`;
        ctx.fillText(`${PART_NAMES[s.part]} is empty`, cx, cy);
      }

      const rot = t * 0.3;
      // Inner orbit: this part's Keepers.
      const r1 = R * 1.22;
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = rgba(col, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r1, 0, 7);
      ctx.stroke();
      ctx.setLineDash([]);
      if (s.part === "core") {
        ctx.fillStyle = muted;
        ctx.font = `400 13px ${font}`;
        ctx.fillText("Only you write here", cx, cy + r1 + 22);
      } else if (s.keepers.length === 0) {
        ctx.fillStyle = muted;
        ctx.font = `400 12px ${font}`;
        ctx.fillText(
          "No Keeper here yet: add one on the Agents page",
          cx,
          cy + r1 + 22,
        );
      }
      s.keepers.forEach((kp, i) => {
        const a = rot + Math.PI * 0.75 + (i * Math.PI * 2) / s.keepers.length;
        const x = cx + Math.cos(a) * r1;
        const y = cy + Math.sin(a) * r1;
        glow(x, y, text, isLive(kp) ? 8 : 6, 1);
        ctx.fillStyle = text;
        ctx.font = `600 13px ${font}`;
        ctx.fillText(kp.name, x, y - 16);
        if (s.picked === kp.id) {
          ctx.strokeStyle = rgba(col, 0.8);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 14, 0, 7);
          ctx.stroke();
        }
        hits.current.push({ kind: "agent", id: kp.id, x, y, r: 18 });
      });

      // Outer orbit: one arc per hat, with its Workers.
      const r2 = R * 1.62;
      const seg = (Math.PI * 2) / Math.max(1, s.hats.length);
      s.hats.forEach((h, hi) => {
        const a0 = -Math.PI / 2 + hi * seg + 0.14 + rot * 0.3;
        const a1 = a0 + seg - 0.28;
        const lit = s.lens === null || s.lens === h.id;
        const busy = h.workers.length > 0;
        ctx.strokeStyle = rgba(h.hue, (busy ? 0.8 : 0.25) * (lit ? 1 : 0.25));
        ctx.lineWidth = busy ? 3 : 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r2, a0, a1);
        ctx.stroke();
        const mid = (a0 + a1) / 2;
        ctx.fillStyle = rgba(h.hue, lit ? 1 : 0.35);
        ctx.font = `600 12px ${font}`;
        // Between the arc's start and its first Worker, kept inside the canvas.
        const label =
          phone || busy ? `${h.name} hat` : `${h.name} hat · no Workers here`;
        const la = busy ? a0 + (a1 - a0) / (2 * (h.workers.length + 1)) : mid;
        const half = ctx.measureText(label).width / 2 + 6;
        const lx = cx + Math.cos(la) * (r2 + 26);
        // On a phone the hat chips under the drawing name the hats, in the same colours.
        if (!phone) {
          ctx.fillText(
            label,
            Math.min(W - half, Math.max(half, lx)),
            cy + Math.sin(la) * (r2 + 26) + 4,
          );
        }
        h.workers.forEach((w, wi) => {
          const wa = a0 + ((a1 - a0) * (wi + 1)) / (h.workers.length + 1);
          const x = cx + Math.cos(wa) * r2;
          const y = cy + Math.sin(wa) * r2;
          ctx.fillStyle = css("--glass-strong");
          ctx.strokeStyle = rgba(h.hue, lit ? 1 : 0.3);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 14, 0, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = lit ? text : rgba(text, 0.35);
          ctx.font = `600 10.5px ${font}`;
          ctx.fillText(w.initials, x, y + 4);
          if (s.picked === w.id) {
            ctx.strokeStyle = rgba(col, 0.8);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y, 19, 0, 7);
            ctx.stroke();
          }
          hits.current.push({ kind: "agent", id: w.id, x, y, r: 18 });
          // A Worker holding a task sends a spark into the part.
          if (
            !still &&
            lit &&
            isLive(w) &&
            placed.length &&
            now - lastSpark > 900
          ) {
            lastSpark = now;
            const to = placed[Math.floor(Math.random() * placed.length)]!;
            sparks.push({
              x0: x,
              y0: y,
              x1: to.x,
              y1: to.y,
              born: now,
              hue: h.hue,
            });
          }
        });
      });

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]!;
        const u = (now - sp.born) / 1100;
        if (u >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const x = sp.x0 + (sp.x1 - sp.x0) * u;
        const y = sp.y0 + (sp.y1 - sp.y0) * u;
        glow(x, y, sp.hue, 3, 1);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const hitAt = (clientX: number, clientY: number): Hit | undefined => {
    const r = ref.current!.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    return hits.current.find(
      (h) => (h.x - x) ** 2 + (h.y - y) ** 2 <= h.r ** 2,
    );
  };

  return (
    <canvas
      ref={ref}
      className="bv-focus-canvas"
      role="img"
      aria-label={`${PART_NAMES[props.scene.part]} in focus: its memory types as clusters, its Keepers on the inner orbit and each hat's Workers on the outer orbit. The panel lists the same.`}
      onPointerMove={(e) => {
        e.currentTarget.style.cursor = hitAt(e.clientX, e.clientY)
          ? "pointer"
          : "default";
      }}
      onClick={(e) => {
        const h = hitAt(e.clientX, e.clientY);
        if (h?.kind === "agent") props.onPickAgent(h.id);
        if (h?.kind === "part") props.onPickPart(h.part);
      }}
    />
  );
}
