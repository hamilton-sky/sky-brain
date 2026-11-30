// What a person does with a goal that is done (D60): archive it (it leaves the board, nothing
// else changes, and unarchive brings it back), or send it to Long-term memory, which queues the
// Librarian's file-goal job. Both are the person's own clicks; agents have neither.
import type { Actor } from "@sky-brain/shared/actor";
import type { TaskStatus } from "@sky-brain/shared/tasks";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, projects } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { fileGoalJob, KEEPERS_PROJECT } from "../keepers/keeper-catalog.ts";
import { queueKeeperJob, type QueueResult } from "../keepers/keeper-jobs.ts";
import { audit, goalWire } from "./goals-service.ts";
import type { GoalRow } from "./wire.ts";

const invalidState = (message: string) =>
  new HttpError(409, "invalid_state", message);

/** Archive (`on`) or unarchive a goal; 409 when it already is in that state. */
export async function setArchived(
  tx: DbOrTx,
  actor: Actor,
  goal: GoalRow,
  on: boolean,
  now: Date,
): Promise<GoalRow> {
  if ((goal.archivedAt !== null) === on) {
    throw invalidState(
      on ? "The goal is already archived." : "The goal is not archived.",
    );
  }
  const [row] = await tx
    .update(goals)
    .set({ archivedAt: on ? now : null, updatedAt: now })
    .where(eq(goals.id, goal.id))
    .returning();
  await audit(tx, actor, goal, on ? "goal.archive" : "goal.unarchive", {});
  return row!;
}

function isDone(counts: Record<TaskStatus, number>): boolean {
  const total = Object.values(counts).reduce((n, c) => n + c, 0);
  return total > 0 && counts.done === total;
}

/**
 * A done goal of the person's own projects: approved, every task done, not a Keeper's own goal.
 * 409 otherwise. Both filing (D60) and an agent's ask to archive (D73) need one.
 */
export async function assertDoneGoal(
  tx: DbOrTx,
  actor: Actor,
  goal: GoalRow,
  now: Date,
  what: string,
): Promise<void> {
  const [project] = await tx
    .select({ slug: projects.slug })
    .from(projects)
    .where(eq(projects.id, goal.projectId));
  if (project?.slug === KEEPERS_PROJECT.slug) {
    throw invalidState(`A Keeper's own goal is not ${what}.`);
  }
  const wire = await goalWire(tx, actor, goal, now);
  if (goal.status !== "approved" || !isDone(wire.counts)) {
    throw invalidState(`Only a goal whose tasks are all done is ${what}.`);
  }
}

/**
 * Queues the Librarian to file a done goal in Long-term memory: 409 unless every task is done,
 * and for the Keepers' own goals.
 */
export async function sendToLongTerm(
  tx: DbOrTx,
  actor: Actor,
  goal: GoalRow,
  now: Date,
): Promise<QueueResult> {
  await assertDoneGoal(tx, actor, goal, now, "filed");
  const result = await queueKeeperJob(
    tx,
    actor,
    goal.workspaceId,
    fileGoalJob(goal),
    now,
    true,
  );
  await audit(tx, actor, goal, "goal.send_to_long_term", {
    queued: result.queued,
  });
  return result;
}
