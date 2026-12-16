// Where a health finding leads (D82): its first ref the app has a page for. A goal opens on the
// Board, an approval opens its link page, a Keeper opens the Keepers page; others stay text.
import type { Route } from "../router.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function findingRoute(refs: readonly string[]): Route | null {
  for (const ref of refs) {
    const [kind, id = ""] = ref.split(":", 2);
    if (kind === "keeper") return { page: "schedules" };
    if (!UUID.test(id)) continue;
    if (kind === "goal") return { page: "board", goal: id };
    if (kind === "approval") return { page: "approval", id };
  }
  return null;
}

export const LEVEL_TONE = {
  ok: "success",
  warn: "warning",
  alert: "danger",
} as const;

/** A rate as a whole percent, or null for "not enough to say". */
export function percent(rate: number | null): string | null {
  return rate === null ? null : `${Math.round(rate * 100)}%`;
}
