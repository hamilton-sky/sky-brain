// `POST /api/v1/tasks/:id/claim` (cloud-task-board spec.md Routes, Design): a 600-second lease
// with a rising `claim_seq`. One transaction: the task and the caller's role (404, 403), the
// per-project advisory lock, the task locked and checked eligible, file overlap with the
// project's live leases (409 `files_busy`), then one conditional update. A refused claim
// changes nothing and writes no event or audit row.
import type { Actor } from "@sky-brain/shared/actor";
import { ClaimRequestSchema } from "@sky-brain/shared/tasks";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import type { Request, RequestHandler } from "express";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import { actorOf } from "@sky-brain/kernel/actor/middleware";
import { runContextOf } from "@sky-brain/kernel/actor/run-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { goals, tasks } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { buildPacket, taskQuery } from "@sky-brain/memory/packet";
import { queryVector, type Semantic } from "@sky-brain/memory/embed/semantic";
import { assertRunScope } from "@sky-brain/kernel/run-tokens/run-scope";
import { eligibleTask, runScopeOf } from "./eligibility.ts";
import { overlaps } from "./file-overlap.ts";
import {
  assertWriter,
  parseRequest,
  pathId,
} from "@sky-brain/kernel/http/request-checks";
import { dependsOnMany } from "./ready.ts";
import { writeTaskEvent } from "./task-events.ts";
import { findTask } from "./tasks-router.ts";
import {
  effectiveTaskStatus,
  hasLiveLease,
  toWireTask,
  type TaskRow,
} from "./wire.ts";

export const LEASE_SECONDS = 600;

/**
 * Two claims share a lock scope unless both name a branch and the branches differ (D58): work
 * headed to different branches merges through git, not through the lock.
 */
function sameScope(a: string | null, b: string | null): boolean {
  return a === null || b === null || a === b;
}

/**
 * 409 `files_busy` when another task of the project holds a live lease on an overlapping path
 * in the same lock scope.
 */
async function assertFilesFree(
  tx: DbOrTx,
  task: TaskRow,
  branch: string | null,
  now: Date,
) {
  const running = await tx
    .select({ files: tasks.files, branch: tasks.holderBranch })
    .from(tasks)
    .where(
      and(
        eq(tasks.projectId, task.projectId),
        ne(tasks.id, task.id),
        eq(tasks.status, "in_progress"),
        gt(tasks.leaseExpiresAt, now),
      ),
    );
  const busy = running.some(
    (r) => sameScope(branch, r.branch) && overlaps(task.files, r.files),
  );
  if (busy) {
    throw new HttpError(
      409,
      "files_busy",
      "A running task holds an overlapping file.",
    );
  }
}

function refused(task: TaskRow, now: Date): HttpError {
  return hasLiveLease(task, now)
    ? new HttpError(409, "already_claimed", "The task is held by a live lease.")
    : new HttpError(409, "not_ready", "The task is not ready.");
}

/**
 * The identity a claim works under (D75): an agent's own identity, else the goal's. An agent under
 * another identity than the goal's is refused (403 `identity_mismatch`): Work's tasks are done
 * as Work. An identity only narrows; an agent with none may take any goal's task.
 */
async function identityForClaim(
  tx: DbOrTx,
  actor: Actor,
  goalId: string,
): Promise<string | null> {
  const [goal] = await tx
    .select({ hatId: goals.hatId })
    .from(goals)
    .where(eq(goals.id, goalId));
  const goalHat = goal?.hatId ?? null;
  const own = actor.kind === "agent" ? (actor.hat ?? null) : null;
  if (own && goalHat && own.id !== goalHat) {
    throw new HttpError(
      403,
      "identity_mismatch",
      `This goal belongs to another identity than ${own.name}; claim it under the goal's identity.`,
    );
  }
  return own?.id ?? goalHat;
}

async function claimTask(
  tx: DbOrTx,
  req: Request,
  id: string,
  branch: string | null,
  t: Date,
) {
  const actor = actorOf(req);
  const { task, role } = await findTask(tx, actor, id);
  assertRunScope(req, task);
  assertWriter(req, role);
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`task-claim:${task.projectId}`}, 0))`,
  );
  const eligible = and(
    eq(tasks.id, id),
    eligibleTask({
      person: personOf(actor),
      now: t,
      runScope: runScopeOf(req),
    }),
  );
  const [before] = await tx.select().from(tasks).where(eligible).for("update");
  if (!before) {
    const [current] = await tx.select().from(tasks).where(eq(tasks.id, id));
    throw refused(current ?? task, t);
  }
  const workHatId = await identityForClaim(tx, actor, before.goalId);
  await assertFilesFree(tx, before, branch, t);
  const who = auditActor(actor);
  const deviceId = runContextOf(req)?.deviceId ?? null;
  const [after] = await tx
    .update(tasks)
    .set({
      status: "in_progress",
      holderActor: who.actor,
      holderPerson: personOf(actor),
      holderDevice: deviceId,
      holderBranch: branch,
      workHatId,
      leaseExpiresAt: new Date(t.getTime() + LEASE_SECONDS * 1000),
      claimSeq: sql`${tasks.claimSeq} + 1`,
      updatedAt: t,
    })
    .where(eligible)
    .returning();
  if (!after) throw refused(before, t);
  if (before.status === "in_progress") {
    await writeTaskEvent(tx, {
      task: after,
      kind: "reclaimed",
      req,
      at: t,
      details: {
        from_actor: before.holderActor,
        from_device: before.holderDevice,
        from_claim_seq: before.claimSeq,
      },
    });
  }
  await writeTaskEvent(tx, { task: after, kind: "claimed", req, at: t });
  await writeAudit(tx, {
    workspaceId: after.workspaceId,
    actor: who.actor,
    action: "task.status",
    targetId: after.id,
    details: {
      ...who.details,
      goal_id: after.goalId,
      from: effectiveTaskStatus(before, t),
      to: "in_progress",
      via: "claim",
      claim_seq: after.claimSeq,
      device_id: deviceId,
      branch,
    },
  });
  return after;
}

export function claimHandler(options: {
  db: Db;
  now: () => Date;
  semantic?: Semantic | undefined;
}): RequestHandler {
  const { db, now } = options;
  return async (req, res) => {
    const id = pathId(req);
    const { branch } = parseRequest(ClaimRequestSchema, req.body ?? {});
    const t = now();
    const row = await db.transaction((tx) =>
      claimTask(tx, req, id, branch ?? null, t),
    );
    const deps = await dependsOnMany(db, [row.id]);
    // The context packet (BUILD-PLAN step 2): data about the person and the task, never a command.
    const context = await buildPacket(
      db,
      actorOf(req),
      { workspaceId: row.workspaceId, title: row.title, body: row.body },
      t,
      await queryVector(options.semantic ?? {}, taskQuery(row)),
    );
    res.status(200).json({
      task: toWireTask(row, deps.get(row.id)!, t),
      lease: {
        claim_seq: row.claimSeq,
        expires_at: row.leaseExpiresAt!.toISOString(),
      },
      context,
    });
  };
}
