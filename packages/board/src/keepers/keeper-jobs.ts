// Keeper jobs (D60, D64): the Board tasks that wake the Keepers. sky-brain never runs a model (hard
// rule 1), so a job is only a task waiting on the Board, in a built-in "Keepers" project of the
// brain, under one standing goal per Keeper. Each Keeper has a mode the person picks: Ask me (a
// job waits for the person's Approve), On its own (a job is pinned at once, since its text is
// fixed server text) or Off. A connected model, usually the person's hourly heartbeat routine,
// claims a ready job with claim_task like any other task, follows its recipe, and only proposes.
import type { Actor } from "@sky-brain/shared/actor";
import { and, desc, eq, sql } from "drizzle-orm";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, projects, taskEvents, tasks } from "@sky-brain/db/schema";
import { taskTextHash } from "../tasks/task-text.ts";
import type { GoalRow } from "../tasks/wire.ts";
import { KEEPERS_PROJECT, STANDING, type KeeperJob } from "./keeper-catalog.ts";
import { keeperState, pushAsk } from "./keeper-settings.ts";
import type { KeeperSlug } from "@sky-brain/shared/keeper-schedule";

/** The brain's Keepers project, made the first time it is needed. */
export async function keepersProject(
  tx: DbOrTx,
  workspaceId: string,
): Promise<string> {
  await tx
    .insert(projects)
    .values({
      workspaceId,
      slug: KEEPERS_PROJECT.slug,
      name: KEEPERS_PROJECT.name,
    })
    .onConflictDoNothing();
  const [row] = await tx
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, workspaceId),
        eq(projects.slug, KEEPERS_PROJECT.slug),
      ),
    );
  return row!.id;
}

/** The Keeper's newest standing goal in that project, locked; undefined when there is none. */
export async function standingGoal(
  tx: DbOrTx,
  projectId: string,
  keeper: KeeperSlug,
): Promise<GoalRow | undefined> {
  const [row] = await tx
    .select()
    .from(goals)
    .where(
      and(
        eq(goals.projectId, projectId),
        eq(goals.title, STANDING[keeper].title),
      ),
    )
    .orderBy(desc(goals.createdAt))
    .limit(1)
    .for("update");
  return row;
}

const authorOf = (actor: Actor) => ({
  authorKind: actor.kind,
  author: actor.kind === "human" ? actor.user_id : actor.agent_id,
  onBehalfOf: personOf(actor),
});

/** The Keeper's standing goal, made as a draft when there is none (or only a rejected one). */
async function ensureStanding(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  projectId: string,
  keeper: KeeperSlug,
  now: Date,
): Promise<GoalRow> {
  const found = await standingGoal(tx, projectId, keeper);
  if (found && found.status !== "cancelled") return found;
  const [goal] = await tx
    .insert(goals)
    .values({
      workspaceId,
      projectId,
      featureId: null,
      title: STANDING[keeper].title,
      body: STANDING[keeper].body,
      executor: "loop",
      status: "draft",
      ...authorOf(actor),
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  const who = auditActor(actor);
  await writeAudit(tx, {
    workspaceId,
    actor: who.actor,
    action: "goal.create",
    targetId: goal!.id,
    details: { ...who.details, project_id: projectId, status: "draft", keeper },
  });
  return goal!;
}

/**
 * Marks a standing goal approved by this person without pinning its other waiting jobs: in Ask
 * me mode each job is still the person's own yes (D20: only their approval lets a task run).
 */
export async function approveStanding(
  tx: DbOrTx,
  actor: Actor & { kind: "human" },
  goal: GoalRow,
  now: Date,
): Promise<void> {
  if (goal.status === "approved" && goal.approvedBy === actor.user_id) return;
  await tx
    .update(goals)
    .set({
      status: "approved",
      approvedBy: actor.user_id,
      approvedAt: now,
      updatedAt: now,
    })
    .where(eq(goals.id, goal.id));
  const who = auditActor(actor);
  await writeAudit(tx, {
    workspaceId: goal.workspaceId,
    actor: who.actor,
    action: "goal.approve",
    targetId: goal.id,
    details: { ...who.details, from: goal.status, pinned: 0, keeper: true },
  });
}

/** Turns a Keeper's standing goal on for the person (they chose On its own or pressed a button). */
export async function turnOnKeeper(
  tx: DbOrTx,
  actor: Actor & { kind: "human" },
  workspaceId: string,
  keeper: KeeperSlug,
  now: Date,
): Promise<GoalRow> {
  const projectId = await keepersProject(tx, workspaceId);
  const goal = await ensureStanding(
    tx,
    actor,
    workspaceId,
    projectId,
    keeper,
    now,
  );
  await approveStanding(tx, actor, goal, now);
  return goal;
}

export type QueueResult =
  | { queued: true; task_id: string; goal_id: string; asks: boolean }
  | {
      queued: false;
      reason: "keeper_off" | "keeper_paused" | "already_waiting";
    };

/**
 * Queues a Keeper job in the brain, inside the caller's transaction. Skipped when the Keeper is
 * Off or paused (or its standing goal was rejected on the Board), or the same job already waits.
 * With `byPerson`, the person asked for this very job (a button): it is pinned, whatever the mode.
 */
export async function queueKeeperJob(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  job: KeeperJob,
  now: Date,
  byPerson = false,
): Promise<QueueResult> {
  const human = byPerson && actor.kind === "human" ? actor : null;
  const state = await keeperState(tx, workspaceId, job.keeper);
  if (!human && state.mode === "off")
    return { queued: false, reason: "keeper_off" };
  if (!human && state.paused) return { queued: false, reason: "keeper_paused" };
  const projectId = await keepersProject(tx, workspaceId);
  const existing = await standingGoal(tx, projectId, job.keeper);
  if (existing?.status === "cancelled" && !human) {
    return { queued: false, reason: "keeper_off" };
  }
  const goal = await ensureStanding(
    tx,
    actor,
    workspaceId,
    projectId,
    job.keeper,
    now,
  );
  const files = [STANDING[job.keeper].lock];
  const textHash = taskTextHash({
    title: job.title,
    body: job.body,
    files,
    context_refs: job.refs,
  });
  const pin =
    human !== null || (state.mode === "auto" && goal.status === "approved");
  const [waiting] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        eq(tasks.goalId, goal.id),
        eq(tasks.status, "pending"),
        eq(tasks.title, job.title),
        eq(tasks.body, job.body),
      ),
    )
    .limit(1);
  if (waiting) {
    if (human) {
      await tx
        .update(tasks)
        .set({ approvedHash: textHash, updatedAt: now })
        .where(eq(tasks.id, waiting.id));
      await approveStanding(tx, human, goal, now);
    }
    return { queued: false, reason: "already_waiting" };
  }
  const [last] = await tx
    .select({ max: sql<number>`coalesce(max(${tasks.position}), -1)::int` })
    .from(tasks)
    .where(eq(tasks.goalId, goal.id));
  const [task] = await tx
    .insert(tasks)
    .values({
      goalId: goal.id,
      workspaceId,
      projectId,
      title: job.title,
      body: job.body,
      lane: job.keeper,
      files,
      contextRefs: job.refs,
      maxAttempts: 3,
      textHash,
      // Server-written text: pinned at once when it may run; otherwise it waits for Approve.
      approvedHash: pin ? textHash : null,
      quarantinedBecause: null,
      position: last!.max + 1,
      ...authorOf(actor),
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  const who = auditActor(actor);
  await tx.insert(taskEvents).values({
    workspaceId,
    taskId: task!.id,
    kind: "created",
    actor: who.actor,
    onBehalfOf: personOf(actor),
    deviceId: null,
    claimSeq: 0,
    at: now,
    details: { keeper: job.keeper },
  });
  await writeAudit(tx, {
    workspaceId,
    actor: who.actor,
    action: "task.create",
    targetId: task!.id,
    details: { ...who.details, goal_id: goal.id, keeper: job.keeper },
  });
  if (human) await approveStanding(tx, human, goal, now);
  if (!pin) await pushAsk(tx, workspaceId, personOf(actor), now);
  return { queued: true, task_id: task!.id, goal_id: goal.id, asks: !pin };
}

/**
 * Runs a queue step in a savepoint, so a failure there never refuses the write that caused it
 * (the capture, the report, the approval): the job is a nudge, the write is the truth.
 */
export async function bestEffort<T>(
  tx: DbOrTx,
  step: (sp: DbOrTx) => Promise<T>,
): Promise<T | null> {
  try {
    return await tx.transaction((sp) => step(sp));
  } catch {
    return null;
  }
}
