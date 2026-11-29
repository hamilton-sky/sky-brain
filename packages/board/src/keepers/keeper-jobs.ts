// Keeper jobs (D60): the Board tasks that wake the Keepers. sky-brain never runs a model (hard
// rule 1), so a job is only a task waiting on the Board, in a built-in "Keepers" project of the
// brain, under one standing goal per Keeper. The person approves a Keeper's standing goal once
// (that turns the Keeper on; rejecting it turns it off), and from then on the jobs the server
// queues for it are pinned at once: their text is written here, from fixed lines and ids only,
// never from what an agent wrote. A connected model or the person's scheduled routine claims a
// job with claim_task like any other task, follows the job's recipe, and only proposes.
import type { Actor } from "@sky-brain/shared/actor";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { DbOrTx } from "@sky-brain/db/client";
import {
  agentProfiles,
  goals,
  memories,
  projects,
  taskEvents,
  tasks,
} from "@sky-brain/db/schema";
import { approveGoal } from "../tasks/goals-service.ts";
import { taskTextHash } from "../tasks/task-text.ts";

export const KEEPERS_PROJECT = { slug: "keepers", name: "Keepers" } as const;

export type KeeperSlug = "secretary" | "librarian";

/** Each Keeper's standing goal, and the pseudo-path its jobs lock so two never run at once. */
const STANDING: Record<
  KeeperSlug,
  { title: string; body: string; lock: string }
> = {
  secretary: {
    title: "Secretary: triage the Inbox",
    body: "Approve this once to turn the Secretary on. Each time something lands in the Inbox, a job appears here for the Secretary (recipe triage-inbox): it types and routes the new items and sends you one approval. It only proposes. Reject this goal to turn the Secretary off.",
    lock: "sky-brain:inbox",
  },
  librarian: {
    title: "Librarian: file into Long-term memory",
    body: "Approve this once to turn the Librarian on. When you keep items in Long-term memory, or send a done goal there, a job appears here for the Librarian (recipes sort-long-term and file-goal): it proposes the type, summary, links and notebook. It only proposes. Reject this goal to turn the Librarian off.",
    lock: "sky-brain:long-term",
  },
};

export interface KeeperJob {
  keeper: KeeperSlug;
  title: string;
  body: string;
  /** Ids the job is about (`goal:<id>`). Two jobs with the same title and body are the same. */
  refs: string[];
}

/** The Inbox job: one waiting job covers every new item, so it carries no ids. */
export const TRIAGE_INBOX: KeeperJob = {
  keeper: "secretary",
  title: "Triage the new Inbox items",
  body: "Follow the book recipe triage-inbox as the Secretary (role secretary): read the newest Inbox items, give each a memory type and a route, and send one request_approval with save_to and memory_type per item. Report this task done with the approval id as proof.",
  refs: [],
};

/** The Long-term job after the person kept items there. */
export const SORT_LONG_TERM: KeeperJob = {
  keeper: "librarian",
  title: "File the entries just kept in Long-term memory",
  body: "Follow the book recipe sort-long-term as the Librarian (role librarian), starting with the newest Long-term entries: check each one's type, summary and links, and propose fixes in one request_approval. Never delete. Report this task done with the approval id, or a summary when nothing needed a change.",
  refs: [],
};

/** The job the "Send to long-term memory" button on a done goal queues. */
export function fileGoalJob(goal: { id: string; title: string }): KeeperJob {
  return {
    keeper: "librarian",
    title: `File the done goal in Long-term memory: ${goal.title}`.slice(
      0,
      200,
    ),
    body: `Follow the book recipe file-goal as the Librarian (role librarian) for goal ${goal.id}: read it with get_goal, capture one summary of what was done and learned, and send one request_approval with the notebook (save_to) and memory_type you propose. Report this task done with the approval id as proof.`,
    refs: [`goal:${goal.id}`],
  };
}

/** The brain's Keepers project, made the first time a job is queued. */
async function keepersProject(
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
async function standingGoal(tx: DbOrTx, projectId: string, keeper: KeeperSlug) {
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

export type QueueResult =
  | { queued: true; task_id: string; goal_id: string }
  | { queued: false; reason: "keeper_off" | "already_waiting" };

/**
 * Queues a Keeper job in the brain, inside the caller's transaction. Skipped when the Keeper is
 * off (its standing goal was rejected) or the same job already waits. With `turnOn`, a person
 * asked for this job themselves (the "Send to long-term memory" button): their click approves
 * the Keeper's standing goal (D20: only the person's own approval lets a task run).
 */
export async function queueKeeperJob(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  job: KeeperJob,
  now: Date,
  turnOn = false,
): Promise<QueueResult> {
  const approves = turnOn && actor.kind === "human";
  const projectId = await keepersProject(tx, workspaceId);
  const standing = STANDING[job.keeper];
  const who = auditActor(actor);
  const author = {
    authorKind: actor.kind,
    author: actor.kind === "human" ? actor.user_id : actor.agent_id,
    onBehalfOf: personOf(actor),
  };
  let goal = await standingGoal(tx, projectId, job.keeper);
  if (goal?.status === "cancelled" && !approves) {
    return { queued: false, reason: "keeper_off" };
  }
  if (!goal || goal.status === "cancelled") {
    [goal] = await tx
      .insert(goals)
      .values({
        workspaceId,
        projectId,
        featureId: null,
        title: standing.title,
        body: standing.body,
        executor: "loop",
        status: "draft",
        ...author,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    await writeAudit(tx, {
      workspaceId,
      actor: who.actor,
      action: "goal.create",
      targetId: goal!.id,
      details: {
        ...who.details,
        project_id: projectId,
        status: "draft",
        keeper: job.keeper,
      },
    });
  }
  const files = [standing.lock];
  const [waiting] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        eq(tasks.goalId, goal!.id),
        eq(tasks.status, "pending"),
        eq(tasks.title, job.title),
        eq(tasks.body, job.body),
      ),
    )
    .limit(1);
  if (waiting) {
    if (approves && goal!.status === "draft") {
      await approveGoal(tx, actor, goal!, now);
    }
    return { queued: false, reason: "already_waiting" };
  }
  const textHash = taskTextHash({
    title: job.title,
    body: job.body,
    files,
    context_refs: job.refs,
  });
  const [last] = await tx
    .select({ max: sql<number>`coalesce(max(${tasks.position}), -1)::int` })
    .from(tasks)
    .where(eq(tasks.goalId, goal!.id));
  const [task] = await tx
    .insert(tasks)
    .values({
      goalId: goal!.id,
      workspaceId,
      projectId,
      title: job.title,
      body: job.body,
      lane: job.keeper,
      files,
      contextRefs: job.refs,
      maxAttempts: 3,
      textHash,
      // Server-written text: pinned at once while the Keeper is on; a draft pins it on approve.
      approvedHash: goal!.status === "approved" ? textHash : null,
      quarantinedBecause: null,
      position: last!.max + 1,
      ...author,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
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
    details: { ...who.details, goal_id: goal!.id, keeper: job.keeper },
  });
  if (approves && goal!.status === "draft") {
    await approveGoal(tx, actor, goal!, now);
  }
  return { queued: true, task_id: task!.id, goal_id: goal!.id };
}

const KEEPER_SLUGS = ["secretary", "librarian", "coach", "consolidator"];

/**
 * True when the caller is working as a Keeper: bound to a Keeper role, or holding a running job
 * in the Keepers project. Their own captures (a Librarian's summary, a Secretary's observation)
 * must not queue another triage, or the Keepers would wake each other forever.
 */
async function actingAsKeeper(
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
    if (profile?.kind === "steward") return true;
    if (profile?.template && KEEPER_SLUGS.includes(profile.template))
      return true;
  }
  const [held] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(tasks.workspaceId, workspaceId),
        eq(projects.slug, KEEPERS_PROJECT.slug),
        eq(tasks.status, "in_progress"),
        eq(tasks.holderActor, auditActor(actor).actor),
        eq(tasks.holderPerson, actor.on_behalf_of),
      ),
    )
    .limit(1);
  return held !== undefined;
}

/**
 * Runs a queue step in a savepoint, so a failure there never refuses the write that caused it
 * (the capture, the report, the approval): the job is a nudge, the write is the truth.
 */
export async function bestEffort(
  tx: DbOrTx,
  step: (sp: DbOrTx) => Promise<QueueResult | null>,
): Promise<QueueResult | null> {
  try {
    return await tx.transaction((sp) => step(sp));
  } catch {
    return null;
  }
}

/** After a capture: something new in an Inbox wakes the Secretary, unless a Keeper wrote it. */
export async function afterCapture(
  tx: DbOrTx,
  actor: Actor,
  entry: { workspaceId: string; memoryId: string },
  now: Date,
): Promise<QueueResult | null> {
  const [memory] = await tx
    .select({ layer: memories.layer })
    .from(memories)
    .where(eq(memories.id, entry.memoryId));
  if (memory?.layer !== "short") return null;
  if (await actingAsKeeper(tx, actor, entry.workspaceId)) return null;
  return queueKeeperJob(tx, actor, entry.workspaceId, TRIAGE_INBOX, now);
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
