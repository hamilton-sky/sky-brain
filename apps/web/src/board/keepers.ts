// The Keepers project (slug `keepers`, D60) holds one standing goal per Keeper, whose tasks are
// the Keeper's jobs. Those goals stay open on purpose (approving one turns that Keeper on), so
// they live on the Keepers page, not on the Board as work to finish (D77). Pure, so it is
// tested without a browser (keepers.test.ts).
import {
  KEEPER_SLUGS,
  type KeeperSlug,
} from "@sky-brain/shared/keeper-schedule";
import type { Goal, Project } from "../api.ts";

const KEEPERS_SLUG = "keepers";

/** The server's English goal-title prefixes, matched as written whatever the page's language. */
const KEEPER_LABEL: Record<KeeperSlug, string> = {
  secretary: "Secretary",
  librarian: "Librarian",
  coach: "Coach",
  consolidator: "Consolidator",
};

export const isKeepersProject = (p: Pick<Project, "slug">): boolean =>
  p.slug === KEEPERS_SLUG;

/** The Keeper a standing goal belongs to: its title starts with "<Name>:" (server text). */
export function keeperOf(goal: Pick<Goal, "title">): KeeperSlug | null {
  for (const k of KEEPER_SLUGS) {
    if (goal.title.startsWith(`${KEEPER_LABEL[k]}:`)) return k;
  }
  return null;
}

export interface KeeperGoals {
  /** Each Keeper's current standing goal: the newest one not rejected, else the newest. */
  standing: Partial<Record<KeeperSlug, Goal>>;
  /** Anything else in the project, shown as ordinary goals. */
  other: Goal[];
}

export function keeperGoals(goals: Goal[]): KeeperGoals {
  const standing: Partial<Record<KeeperSlug, Goal>> = {};
  const other: Goal[] = [];
  const newestFirst = [...goals].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  for (const g of newestFirst) {
    const k = keeperOf(g);
    if (!k) {
      other.push(g);
      continue;
    }
    const seen = standing[k];
    if (!seen || (seen.status === "cancelled" && g.status !== "cancelled"))
      standing[k] = g;
  }
  return { standing, other };
}

export type KeeperState = "on" | "ask" | "off" | "paused" | "not-on";

/**
 * How a Keeper stands. The mode on the Schedules page decides (D65): a rejected standing goal
 * means off; Ask me with a draft goal still asks (approving a job turns the goal on). Without
 * the Schedules view, the goal's status is all there is.
 */
export function keeperState(
  goal: Goal | undefined,
  mode: "ask" | "auto" | "off" | undefined,
  paused = false,
): KeeperState {
  if (mode === "off" || goal?.status === "cancelled") return "off";
  if (mode === undefined) return goal?.status === "approved" ? "on" : "not-on";
  if (paused) return "paused";
  return mode === "auto" ? "on" : "ask";
}

/** The badge tone for each state; its words are `keeperState.<state>` in the catalog. */
export const STATE_TONE: Record<
  KeeperState,
  "success" | "accent" | "neutral" | "warning"
> = {
  on: "success",
  ask: "accent",
  paused: "warning",
  off: "neutral",
  "not-on": "warning",
};
