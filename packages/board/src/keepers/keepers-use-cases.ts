// Keeper use cases behind `/api/v1/keepers` (D65), the Schedules page, and the heartbeat tool.
// Members read; only people change a Keeper's mode or schedule, the time zone, or Approve or Skip a
// waiting job (the router lets only people). An agent may propose a change, which applies only on
// the person's yes to an approval request (D81). The heartbeat is the one write an agent makes here:
// the routine's check-in, which only queues jobs on the Board. Check order after the router's:
// membership (404); role (403); state (409).
import { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  describeSchedule,
  KeeperSlugSchema,
  nextSlot,
  type KeeperSettingsUpdate,
  type KeeperSlug,
} from "@sky-brain/shared/keeper-schedule";
import type { KeepersView, KeeperWire } from "@sky-brain/shared/keepers";
import { and, desc, eq, sql } from "drizzle-orm";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { goals, tasks } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { personFor } from "@sky-brain/kernel/policy/policy";
import { assertWriter } from "@sky-brain/kernel/run-tokens/run-scope";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { defaultWorkspace } from "@sky-brain/memory/memories";
import { liveTextHash } from "../tasks/eligibility.ts";
import { KEEPER_NAMES } from "./keeper-catalog.ts";
import { askedEvents } from "./keeper-events.ts";
import { keeperHeartbeat, lastSeen } from "./keeper-heartbeat.ts";
import {
  approveStanding,
  keepersProject,
  standingGoal,
} from "./keeper-jobs.ts";
import {
  applyKeeperChange,
  insertKeeperProposal,
  keeperProposalText,
} from "./keeper-proposals.ts";
import { keeperStates, setTimeZone } from "./keeper-settings.ts";

const notFound = () => new HttpError(404, "not_found", "No such job.");

/** The brain named, or the caller's own; 404 unless the caller's person is a member. */
async function brainOf(
  db: DbOrTx,
  ctx: CallContext,
  workspaceId: string | undefined,
  write: boolean,
): Promise<string> {
  const { actor } = ctx;
  const id = workspaceId ?? (await defaultWorkspace(db, actor));
  const scope = await resolveScope(db, actor, { workspace_id: id });
  if (write) assertWriter(ctx, scope.role);
  return scope.workspaceId;
}

async function keeperWire(
  db: DbOrTx,
  workspaceId: string,
  projectId: string,
  tz: string,
  now: Date,
): Promise<KeeperWire[]> {
  const out: KeeperWire[] = [];
  for (const s of await keeperStates(db, workspaceId)) {
    const goal = await standingGoal(db, projectId, s.keeper);
    const jobs = goal
      ? await db
          .select()
          .from(tasks)
          .where(eq(tasks.goalId, goal.id))
          .orderBy(desc(tasks.createdAt))
          .limit(50)
      : [];
    const done = jobs.find((t) => t.status === "done");
    const pending = jobs.filter((t) => t.status === "pending");
    const off = s.mode === "off" || s.paused || goal?.status === "cancelled";
    const next = off ? null : nextSlot(s.schedule, tz, now);
    out.push({
      keeper: s.keeper,
      name: KEEPER_NAMES[s.keeper],
      mode: goal?.status === "cancelled" ? "off" : s.mode,
      schedule: s.schedule,
      schedule_text: describeSchedule(s.schedule),
      paused: s.paused,
      last_run_at: done?.updatedAt.toISOString() ?? null,
      next_run_at: next?.toISOString() ?? null,
      waiting: pending
        .filter((t) => t.approvedHash === null)
        .map((t) => ({
          task_id: t.id,
          title: t.title,
          created_at: t.createdAt.toISOString(),
        })),
      ready: pending.filter((t) => t.approvedHash !== null).length,
    });
  }
  return out;
}

async function view(
  db: DbOrTx,
  workspaceId: string,
  now: Date,
): Promise<KeepersView> {
  const projectId = await keepersProject(db, workspaceId);
  const beat = await lastSeen(db, workspaceId);
  return {
    workspace_id: workspaceId,
    time_zone: beat.time_zone,
    heartbeat_at: beat.at?.toISOString() ?? null,
    keepers: await keeperWire(db, workspaceId, projectId, beat.time_zone, now),
  };
}

/** A waiting Keepers job in a brain the person may write, locked. */
async function findJob(tx: DbOrTx, ctx: CallContext, taskId: string) {
  const [row] = await tx
    .select({ task: tasks, goal: goals })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(eq(tasks.id, taskId))
    .for("update", { of: tasks });
  if (!row) throw notFound();
  const scope = await resolveScope(tx, ctx.actor, {
    workspace_id: row.task.workspaceId,
  }).catch(() => {
    throw notFound();
  });
  const projectId = await keepersProject(tx, scope.workspaceId);
  if (row.task.projectId !== projectId) throw notFound();
  assertWriter(ctx, scope.role);
  if (row.task.status !== "pending") {
    throw new HttpError(409, "invalid_state", "This job is no longer waiting.");
  }
  return row;
}

/** The Keeper a path names; 404 for any other word. */
export const keeperSlugOf = (raw: unknown): KeeperSlug => {
  const parsed = KeeperSlugSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(404, "not_found", "No such Keeper.");
  return parsed.data;
};

/** The Schedules page of the brain named, or of the caller's own. */
export async function keepersView(
  db: DbOrTx,
  ctx: CallContext,
  workspaceId: string | undefined,
  t: Date,
): Promise<KeepersView> {
  return view(db, await brainOf(db, ctx, workspaceId, false), t);
}

/**
 * The routine's check-in: queues what is due and returns the ready jobs. A job that waits for
 * the person is emitted as `keeper_asked` on `events` (the app pushes it, D65).
 */
export async function heartbeat(
  db: Db,
  ctx: CallContext,
  workspaceId: string | undefined,
  t: Date,
  events = new DomainEvents(),
) {
  return db.transaction(async (tx) => {
    const ws = await brainOf(tx, ctx, workspaceId, true);
    const beat = await keeperHeartbeat(tx, ctx.actor, ws, t);
    for (const asked of askedEvents(ctx.actor, ws, beat.queued)) {
      await events.emit(tx, asked, t);
    }
    return beat;
  });
}

export async function changeTimeZone(
  db: Db,
  ctx: CallContext,
  workspaceId: string | undefined,
  timeZone: string,
  now: () => Date,
): Promise<KeepersView> {
  personFor(ctx.actor, "settings");
  const ws = await brainOf(db, ctx, workspaceId, true);
  await setTimeZone(db, ws, timeZone);
  return view(db, ws, now());
}

export async function changeKeeper(
  db: Db,
  ctx: CallContext,
  keeper: KeeperSlug,
  change: KeeperSettingsUpdate,
  workspaceId: string | undefined,
  now: () => Date,
): Promise<KeepersView> {
  const actor = personFor(ctx.actor, "settings");
  const t = now();
  const ws = await db.transaction(async (tx) => {
    const ws = await brainOf(tx, ctx, workspaceId, true);
    await applyKeeperChange(tx, actor, ws, keeper, change, t);
    return ws;
  });
  return view(db, ws, now());
}

/**
 * Proposes a change to a Keeper (D81), by an agent or a person who may write the brain. It
 * changes nothing: the person applies it by approving the proposal through request_approval.
 */
export async function proposeKeeperChange(
  db: Db,
  ctx: CallContext,
  keeper: KeeperSlug,
  change: KeeperSettingsUpdate,
  workspaceId: string | undefined,
  t: Date,
) {
  return db.transaction(async (tx) => {
    const ws = await brainOf(tx, ctx, workspaceId, true);
    const row = await insertKeeperProposal(
      tx,
      ctx.actor,
      ws,
      keeper,
      change,
      t,
    );
    const text = await keeperProposalText(tx, row);
    return {
      proposal: {
        id: row.id,
        workspace_id: ws,
        keeper,
        change: row.change,
        status: row.status,
        title: text.title,
        created_at: row.createdAt.toISOString(),
      },
      next: `request_approval { items: [{ kind: "keeper_change", id: "${row.id}" }], reason } and send the person the link`,
    };
  });
}

export async function approveJob(
  db: Db,
  ctx: CallContext,
  id: string,
  now: () => Date,
): Promise<KeepersView> {
  const actor = personFor(ctx.actor, "approve");
  const t = now();
  const ws = await db.transaction(async (tx) => {
    const { task, goal } = await findJob(tx, ctx, id);
    await tx
      .update(tasks)
      .set({
        textHash: liveTextHash,
        approvedHash: liveTextHash,
        updatedAt: t,
      })
      .where(eq(tasks.id, task.id));
    await approveStanding(tx, actor, goal, t);
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId: task.workspaceId,
      actor: who.actor,
      action: "task.approve",
      targetId: task.id,
      details: { ...who.details, keeper: task.lane },
    });
    return task.workspaceId;
  });
  return view(db, ws, now());
}

export async function skipJob(
  db: Db,
  ctx: CallContext,
  id: string,
  now: () => Date,
): Promise<KeepersView> {
  personFor(ctx.actor, "reject");
  const ws = await db.transaction(async (tx) => {
    const { task } = await findJob(tx, ctx, id);
    await tx
      .delete(tasks)
      .where(and(eq(tasks.id, task.id), sql`${tasks.holderActor} is null`));
    const who = auditActor(ctx.actor);
    await writeAudit(tx, {
      workspaceId: task.workspaceId,
      actor: who.actor,
      action: "task.skip",
      targetId: task.id,
      details: { ...who.details, keeper: task.lane, title: task.title },
    });
    return task.workspaceId;
  });
  return view(db, ws, now());
}
