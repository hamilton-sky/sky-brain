// What each approval item is pinned to when asked (D31): a goal's status and tasks, an entry's
// trust and version, a Keeper change's status and the Keeper's settings (D81). Approving checks
// the pin again, so what the person saw is what gets applied.
import { count, eq, max } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, goals, tasks, type PinnedItem } from "@sky-brain/db/schema";
import { keeperProposalPin } from "@sky-brain/board/keepers/keeper-proposals";

/** The state a goal is in, as one string: its status, its last change, and its tasks'. */
export async function goalPin(
  db: DbOrTx,
  goalId: string,
): Promise<string | null> {
  const [goal] = await db
    .select({ status: goals.status, updatedAt: goals.updatedAt })
    .from(goals)
    .where(eq(goals.id, goalId));
  if (!goal) return null;
  const [t] = await db
    .select({ n: count(), last: max(tasks.updatedAt) })
    .from(tasks)
    .where(eq(tasks.goalId, goalId));
  return `${goal.status}|${goal.updatedAt.getTime()}|${t?.n ?? 0}|${t?.last?.getTime() ?? 0}`;
}

async function entryPin(db: DbOrTx, entryId: string): Promise<string | null> {
  const [entry] = await db
    .select({ version: entries.version, trust: entries.trust })
    .from(entries)
    .where(eq(entries.id, entryId));
  return entry ? `${entry.trust}|v${entry.version}` : null;
}

const PINS = {
  goal: goalPin,
  entry: entryPin,
  keeper_change: keeperProposalPin,
};
export const pinOf = (db: DbOrTx, item: Pick<PinnedItem, "kind" | "id">) =>
  PINS[item.kind](db, item.id);
