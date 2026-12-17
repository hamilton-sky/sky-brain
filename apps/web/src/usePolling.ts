// Calls `read` now and every `ms` after, but only while the page is visible (D86). A hidden tab,
// a minimised window or a phone app in the background asks the server nothing: every poll is a
// serverless function run, and Vercel bills its CPU time. Coming back after a full interval reads
// at once, so the view is fresh when the person looks.
import { useEffect, useRef } from "react";

/** Polling intervals. Agents' work is minutes long, so a minute is live enough. */
export const POLL = {
  board: 30_000,
  approvals: 30_000,
  brain: 60_000,
} as const;

/** The part of `document` polling needs; tests pass a fake. */
export interface PageVisibility {
  readonly visibilityState: string;
  addEventListener(type: "visibilitychange", fn: () => void): void;
  removeEventListener(type: "visibilitychange", fn: () => void): void;
}

/** Starts polling; returns the function that stops it. */
export function startPolling(
  read: () => void,
  ms: number,
  page: PageVisibility,
  now: () => number = Date.now,
): () => void {
  let last = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    last = now();
    read();
  };
  const start = () => {
    if (timer === undefined) timer = setInterval(tick, ms);
  };
  const stop = () => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };
  const onVisibility = () => {
    if (page.visibilityState === "hidden") return stop();
    if (now() - last >= ms) tick();
    start();
  };
  tick();
  if (page.visibilityState !== "hidden") start();
  page.addEventListener("visibilitychange", onVisibility);
  return () => {
    stop();
    page.removeEventListener("visibilitychange", onVisibility);
  };
}

/** `key`: a change (another project, say) reads at once and restarts the interval. */
export function usePolling(
  read: () => void,
  ms: number,
  on = true,
  key?: unknown,
): void {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (!on) return;
    return startPolling(() => latest.current(), ms, document);
  }, [ms, on, key]);
}
