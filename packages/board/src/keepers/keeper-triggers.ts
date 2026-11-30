// What wakes a Keeper (D60, D65): a few new Inbox items, items kept in Long-term memory, a goal
// whose last task is done. Each trigger only queues a job (keeper-jobs.ts), in the Keeper's mode;
// nothing here runs anything. A Keeper's own writes never wake a Keeper, so jobs cannot loop.
import type { Actor } from "@sky-brain/shared/actor";
import { KEEPER_SLUGS } from "@sky-brain/shared/keeper-schedule";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  ne,
  type SQL,
} from "drizzle-orm";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import {
  agentProfiles,
  entries,
  goals,
  memories,
  projects,
  tasks,
} from "@sky-brain/db/schema";
import {
  debriefGoalJob,
  fileGoalJob,
  KEEPERS_PROJECT,
  SORT_LONG_TERM,
  TRIAGE_INBOX,
} from "./keeper-catalog.ts";
import { queueKeeperJob, type QueueResult } from "./keeper-jobs.ts";

/** New Inbox items since the Secretary's last job that make it ask to run (D65). */
export const INBOX_BATCH = 5;
/** An Inbox item waiting this long makes it ask even below the batch (checked at the heartbeat). */
export const INBOX_WAIT_MS = 24 * 3_600_000;
/**
 * The Secretary asks at most once a day (D72): one triage job, so one Inbox card, a day. 20 hours,
 * not 24, so a daily slot that runs a little later or earlier than yesterday's is not skipped.
 */
export const SECRETARY_GAP_MS = 20 * 3_600_000;

const isKeeperSlug = (s: string | null): boolean =>
  s !== null && (KEEPER_SLUGS as readonly string[]).includes(s);

/** The newest job in the brain's Keepers project that matches `where`, if any. */
function keepersJobs(tx: DbOrTx, workspaceId: string, where: SQL) {
  return tx
    .select({ id: tasks.id, at: tasks.createdAt })
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(tasks.workspaceId, workspaceId),
        eq(projects.slug, KEEPERS_PROJECT.slug),
        where,
      ),
    )
    .orderBy(desc(tasks.createdAt))
    .limit(1);
}

/** True when the writer is a Keeper: a Keeper-bound role, or the holder of a running Keepers job. */
export async function actingAsKeeper(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
): Promise<boolean> {
  if (actor.kind !== "agent") return false;
  if (actor.profile) {
    const [profile] = await tx
      .select({ kind: agentProfiles.kind, template: agentProfiles.template })
      .from(agentProfiles)
      .where(
        and(
          eq(agentProfiles.id, actor.profile.id),
          eq(agentProfiles.userId, actor.on_behalf_of),
        ),
      );
    if (profile?.kind === "steward" || isKeeperSlug(profile?.template ?? null))
      return true;
  }
  const [held] = await keepersJobs(
    tx,
    workspaceId,
    and(
      eq(tasks.status, "in_progress"),
      eq(tasks.holderActor, auditActor(actor).actor),
      eq(tasks.holderPerson, actor.on_behalf_of),
    )!,
  );
  return held !== undefined;
}

/** When the Secretary's newest job was queued, or the epoch when it never was. */
async function lastSecretaryJob(
  tx: DbOrTx,
  workspaceId: string,
): Promise<Date> {
  const [row] = await keepersJobs(tx, workspaceId, eq(tasks.lane, "secretary"));
  return row?.at ?? new Date(0);
}

/** False while the Secretary's last job is less than a day old (D72): nothing new is queued. */
export async function secretaryRested(
  tx: DbOrTx,
  workspaceId: string,
  now: Date,
): Promise<boolean> {
  const last = await lastSecretaryJob(tx, workspaceId);
  return +now - +last >= SECRETARY_GAP_MS;
}

/** The Inbox items no Secretary job has seen yet: how many, and when the oldest came. */
export async function inboxWaiting(
  tx: DbOrTx,
  workspaceId: string,
): Promise<{ count: number; oldest: Date | null }> {
  const since = await lastSecretaryJob(tx, workspaceId);
  const where = and(
    eq(entries.workspaceId, workspaceId),
    eq(entries.layer, "short"),
    gt(entries.createdAt, since),
  );
  const [n] = await tx.select({ n: count() }).from(entries).where(where);
  const [first] = await tx
    .select({ at: entries.createdAt })
    .from(entries)
    .where(where)
    .orderBy(asc(entries.createdAt))
    .limit(1);
  return { count: n?.n ?? 0, oldest: first?.at ?? null };
}

/**
 * After a capture: once a few new items wait in the Inbox (D65: 5 since the Secretary's last
 * job), the Secretary asks to run, at most once a day (D72). A Keeper's own capture never counts
 * as a trigger.
 */
export async function afterCapture(
  tx: DbOrTx,
  actor: Actor,
  entry: { workspaceId: string; layer: string },
  now: Date,
): Promise<QueueResult | null> {
  if (entry.layer !== "short") return null;
  if (await actingAsKeeper(tx, actor, entry.workspaceId)) return null;
  const waiting = await inboxWaiting(tx, entry.workspaceId);
  if (waiting.count < INBOX_BATCH) return null;
  if (!(await secretaryRested(tx, entry.workspaceId, now))) return null;
  return queueKeeperJob(tx, actor, entry.workspaceId, TRIAGE_INBOX, now);
}

/** The entries router's hook (REST and MCP alike): something new in an Inbox may wake the Secretary. */
export function keeperOnCaptured(db: Db, now: () => Date) {
  return async (
    actor: Actor,
    entry: { workspaceId: string; layer: string },
  ) => {
    await db.transaction((tx) => afterCapture(tx, actor, entry, now()));
  };
}

/** After the person kept entries in memories: any Long-term one wakes the Librarian. */
export async function afterKept(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  memoryIds: string[],
  now: Date,
): Promise<QueueResult | null> {
  if (memoryIds.length === 0) return null;
  const long = await tx
    .select({ id: memories.id })
    .from(memories)
    .where(
      and(
        inArray(memories.id, memoryIds),
        eq(memories.workspaceId, workspaceId),
        eq(memories.layer, "long"),
      ),
    )
    .limit(1);
  if (long.length === 0) return null;
  return queueKeeperJob(tx, actor, workspaceId, SORT_LONG_TERM, now);
}

/**
 * After a task is done: when it was the last open task of a goal outside the Keepers project,
 * the Coach asks to debrief the goal and the Librarian to file it (each in its own mode).
 */
export async function afterGoalDone(
  tx: DbOrTx,
  actor: Actor,
  task: { goalId: string },
  now: Date,
): Promise<QueueResult[]> {
  const [goal] = await tx
    .select({
      id: goals.id,
      title: goals.title,
      workspaceId: goals.workspaceId,
      slug: projects.slug,
    })
    .from(goals)
    .innerJoin(projects, eq(projects.id, goals.projectId))
    .where(eq(goals.id, task.goalId));
  if (!goal || goal.slug === KEEPERS_PROJECT.slug) return [];
  const [open] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.goalId, goal.id), ne(tasks.status, "done")))
    .limit(1);
  if (open) return [];
  if (await actingAsKeeper(tx, actor, goal.workspaceId)) return [];
  return [
    await queueKeeperJob(
      tx,
      actor,
      goal.workspaceId,
      debriefGoalJob(goal),
      now,
    ),
    await queueKeeperJob(tx, actor, goal.workspaceId, fileGoalJob(goal), now),
  ];
}
