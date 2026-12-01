// The report use cases behind `POST /api/v1/tasks/:id/renew`, `/release` (verb `claim`), `/done`
// and `/fail` (verb `report`) and their MCP tools (cloud-task-board spec.md Routes, Design). Each is one transaction around one conditional
// update fenced by the lease: the task in progress, the `claim_seq` sent, the caller's actor,
// person and device as the holder, and a lease that runs out after now. No row: 409
// `lease_lost` (done again by the same holder with the same `claim_seq` is a 200 with no new
// event), then, for renew and done only, 409 `goal_cancelled`. A refused report changes nothing
// and writes no event or audit row.
import type { DoneRequest, FailRequest, Proof } from "@sky-brain/shared/tasks";
import type { Lesson } from "@sky-brain/shared/memory";
import { and, eq, gt, inArray, sql, type SQL } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import {
  deviceIdOf,
  runScopeOf,
  type CallContext,
} from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { goals, taskDeps, tasks } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { captureInTx } from "@sky-brain/memory/entries-service";
import { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  assertRunScope,
  assertWriter,
} from "@sky-brain/kernel/run-tokens/run-scope";
import { LEASE_SECONDS } from "./claim.ts";
import { eligibleTask } from "./eligibility.ts";
import { blockDependents } from "./fail-cascade.ts";
import { writeTaskEvent } from "./task-events.ts";
import { dependsOn, findTask } from "./task-lookup.ts";
import { withholdSecrets } from "@sky-brain/kernel/guards/write-guards";
import { toWireTask, type TaskRow } from "./wire.ts";

type Verb = "renew" | "release" | "done" | "fail";

interface Fence {
  ctx: CallContext;
  id: string;
  claimSeq: number;
  t: Date;
}

/** The caller is the holder of this `claim_seq`: actor, person and device from the token. */
function heldBy({ ctx, id, claimSeq }: Fence): SQL {
  const { actor } = ctx;
  const deviceId = deviceIdOf(ctx);
  return and(
    eq(tasks.id, id),
    eq(tasks.claimSeq, claimSeq),
    eq(tasks.holderActor, auditActor(actor).actor),
    eq(tasks.holderPerson, personOf(actor)),
    sql`${tasks.holderDevice} is not distinct from ${deviceId}::uuid`,
  )!;
}

/** The lease the caller sent is still live. */
const liveLease = (f: Fence): SQL =>
  and(
    heldBy(f),
    eq(tasks.status, "in_progress"),
    gt(tasks.leaseExpiresAt, f.t),
  )!;

const goalOpen = sql`exists (select 1 from ${goals} where ${goals.id} = ${tasks.goalId} and ${goals.status} <> 'cancelled')`;

const noHolder = {
  holderActor: null,
  holderPerson: null,
  holderDevice: null,
  holderBranch: null,
  leaseExpiresAt: null,
};

const lost = () =>
  new HttpError(409, "lease_lost", "The lease is gone or not yours.");

/**
 * One conditional update under the fence (renew and done also need the goal not cancelled).
 * No row: 409 `lease_lost`, or `goal_cancelled` when only the goal stood in the way.
 */
async function fencedUpdate(
  tx: DbOrTx,
  f: Fence,
  verb: Verb,
  set: PgUpdateSetSource<typeof tasks>,
): Promise<TaskRow> {
  const needsOpenGoal = verb === "renew" || verb === "done";
  const [row] = await tx
    .update(tasks)
    .set({ ...set, updatedAt: f.t })
    .where(needsOpenGoal ? and(liveLease(f), goalOpen) : liveLease(f))
    .returning();
  if (row) return row;
  const [held] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(liveLease(f));
  if (held && needsOpenGoal) {
    throw new HttpError(409, "goal_cancelled", "The goal was cancelled.");
  }
  throw lost();
}

/** `task.status` audit for a change made by this call. */
async function auditStatus(
  tx: DbOrTx,
  ctx: CallContext,
  row: TaskRow,
  to: string,
  via: Verb,
) {
  const who = auditActor(ctx.actor);
  await writeAudit(tx, {
    workspaceId: row.workspaceId,
    actor: who.actor,
    action: "task.status",
    targetId: row.id,
    details: {
      ...who.details,
      goal_id: row.goalId,
      from: "in_progress",
      to,
      via,
      claim_seq: row.claimSeq,
      device_id: deviceIdOf(ctx),
    },
  });
}

/** Proof with every string passed through `withholdSecrets`. */
function withheldProof(proof: Proof): Proof {
  const w = (s: string | undefined) =>
    s === undefined ? undefined : withholdSecrets(s);
  return JSON.parse(
    JSON.stringify({
      gates: proof.gates?.map((g) => ({
        name: w(g.name),
        ok: g.ok,
        summary: w(g.summary),
      })),
      commit: w(proof.commit),
      pr_url: w(proof.pr_url),
      summary: w(proof.summary),
    }),
  ) as Proof;
}

/** Tasks that wait on `taskId` and the eligibility filter of ready and claim now passes. */
async function newlyReady(
  tx: DbOrTx,
  ctx: CallContext,
  taskId: string,
  t: Date,
) {
  const rows = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        inArray(
          tasks.id,
          tx
            .select({ id: taskDeps.taskId })
            .from(taskDeps)
            .where(eq(taskDeps.dependsOnId, taskId)),
        ),
        eligibleTask({
          person: personOf(ctx.actor),
          now: t,
          runScope: runScopeOf(ctx),
        }),
      ),
    )
    .orderBy(tasks.position);
  return rows.map((r) => r.id);
}

/**
 * The lessons a finished task proposes (BUILD-PLAN step 2): each a capture into the default
 * Inbox of the task's workspace, topic `lesson`, pointing at the task. In the done
 * transaction, so a lesson that is refused (a secret, a missing summary) refuses the report.
 */
async function proposeLessons(
  tx: DbOrTx,
  f: Fence,
  task: TaskRow,
  lessons: Lesson[],
  events: DomainEvents,
): Promise<string[]> {
  const ids: string[] = [];
  for (const lesson of lessons) {
    const row = await captureInTx(
      tx,
      f.ctx.actor,
      {
        ...lesson,
        // A lesson is know-how unless its writer says otherwise (D53).
        memory_type: lesson.memory_type ?? "procedural",
        workspace_id: task.workspaceId,
        topic: "lesson",
        refs: [...(lesson.refs ?? []), `task:${task.id}`],
      },
      f.t,
    );
    ids.push(row.id);
    if (ids.length === 1) {
      // New lessons in the Inbox may wake the Secretary (D60).
      await events.emit(
        tx,
        { type: "entry_captured", actor: f.ctx.actor, entry: row },
        f.t,
      );
    }
  }
  return ids;
}

/** One transaction: 404 for an unknown or unseen task, 403 for a viewer, then `run`. */
function reportUseCase<B extends { claim_seq: number }, R, W>(
  db: Db,
  run: (tx: DbOrTx, f: Fence, body: B, task: TaskRow) => Promise<R>,
  reply: (result: R, t: Date) => W | Promise<W>,
) {
  return async (ctx: CallContext, id: string, body: B, t: Date) => {
    const result = await db.transaction(async (tx) => {
      const { task, role } = await findTask(tx, ctx.actor, id, true);
      assertRunScope(ctx, task);
      assertWriter(ctx, role);
      return run(tx, { ctx, id, claimSeq: body.claim_seq, t }, body, task);
    });
    return reply(result, t);
  };
}

/**
 * Renew, release, done and fail: each `(ctx, taskId, body, now)`. A done task and its lessons
 * are emitted on `events` (the Keepers subscribe, D60).
 */
export function reportTasks(db: Db, events = new DomainEvents()) {
  const wire = async (row: TaskRow, t: Date) =>
    toWireTask(row, await dependsOn(db, row.id), t);

  const renew = reportUseCase(
    db,
    async (tx, f: Fence) => {
      const row = await fencedUpdate(tx, f, "renew", {
        leaseExpiresAt: new Date(f.t.getTime() + LEASE_SECONDS * 1000),
      });
      await writeTaskEvent(tx, {
        task: row,
        kind: "renewed",
        ctx: f.ctx,
        at: f.t,
      });
      return row;
    },
    (row) => ({
      lease: {
        claim_seq: row.claimSeq,
        expires_at: row.leaseExpiresAt!.toISOString(),
      },
    }),
  );

  const release = reportUseCase(
    db,
    async (tx, f: Fence) => {
      const row = await fencedUpdate(tx, f, "release", {
        status: "pending",
        ...noHolder,
      });
      await writeTaskEvent(tx, {
        task: row,
        kind: "released",
        ctx: f.ctx,
        at: f.t,
      });
      await auditStatus(tx, f.ctx, row, "pending", "release");
      return row;
    },
    async (row, t) => ({ task: await wire(row, t) }),
  );

  const done = reportUseCase(
    db,
    async (tx, f: Fence, body: DoneRequest, task: TaskRow) => {
      const [again] = await tx
        .select()
        .from(tasks)
        .where(and(heldBy(f), eq(tasks.status, "done")));
      let row = again;
      let lessons: string[] = [];
      if (!row) {
        row = await fencedUpdate(tx, f, "done", {
          status: "done",
          proof: withheldProof(body.proof),
        });
        await writeTaskEvent(tx, {
          task: row,
          kind: "done",
          ctx: f.ctx,
          at: f.t,
        });
        await auditStatus(tx, f.ctx, row, "done", "done");
        lessons = await proposeLessons(tx, f, task, body.lessons ?? [], events);
        // The goal's last task done may wake the Coach and the Librarian (D65).
        await events.emit(
          tx,
          { type: "task_done", actor: f.ctx.actor, task: row },
          f.t,
        );
      }
      return { row, ready: await newlyReady(tx, f.ctx, row.id, f.t), lessons };
    },
    async ({ row, ready, lessons }, t) => ({
      task: await wire(row, t),
      newly_ready: ready,
      lessons,
    }),
  );

  const fail = reportUseCase(
    db,
    async (tx, f: Fence, body: FailRequest, task: TaskRow) => {
      // The row is locked (findTask), so its attempts are current.
      const final = task.attempts + 1 >= task.maxAttempts;
      const row = await fencedUpdate(tx, f, "fail", {
        status: final ? "failed" : "pending",
        attempts: sql`${tasks.attempts} + 1`,
        failReason: withholdSecrets(body.reason),
        ...noHolder,
      });
      const blocked = final ? await blockDependents(tx, row, f.ctx, f.t) : [];
      await writeTaskEvent(tx, {
        task: row,
        kind: "failed",
        ctx: f.ctx,
        at: f.t,
        details: final ? { final, blocked } : { final },
      });
      await auditStatus(tx, f.ctx, row, row.status, "fail");
      return { row, blocked };
    },
    async ({ row, blocked }, t) => ({ task: await wire(row, t), blocked }),
  );

  return { renew, release, done, fail };
}
