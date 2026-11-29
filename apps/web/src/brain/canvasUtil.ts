// Small helpers for the Focus drawing: seeded randomness and colours with alpha.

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
