// `/api/v1/keepers` (D65): the Schedules page. Members read; only people change a Keeper's mode
// or schedule, the time zone, or Approve or Skip a waiting job. The heartbeat is the one write an
// agent makes here: the routine's check-in, which only queues jobs on the Board. Check order:
// actor (app); humans only; the board-write rate limit; request shape; membership (404); role
// (403); state (409).
import type { Actor } from "@sky-brain/shared/actor";
import {
  describeSchedule,
  KeeperSettingsUpdateSchema,
  KeeperSlugSchema,
  nextSlot,
  type KeeperSlug,
} from "@sky-brain/shared/keeper-schedule";
import {
  HeartbeatRequestSchema,
  KeepersQuerySchema,
  TimeZoneRequestSchema,
  type KeepersView,
  type KeeperWire,
} from "@sky-brain/shared/keepers";
import { IdSchema } from "@sky-brain/shared/scope";
import { and, desc, eq, sql } from "drizzle-orm";
import express, { type Request, type Router } from "express";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import { actorOf } from "@sky-brain/kernel/actor/middleware";
import { requireHuman } from "@sky-brain/kernel/actor/require-human";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { goals, tasks } from "@sky-brain/db/schema";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  boardWriteLimit,
  parseRequest,
} from "@sky-brain/kernel/http/request-checks";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import { assertWriter } from "@sky-brain/kernel/run-tokens/run-scope";
import { validate } from "@sky-brain/kernel/http/validate";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { ownWorkspace } from "@sky-brain/memory/memories";
import { liveTextHash } from "../tasks/eligibility.ts";
import { KEEPER_NAMES } from "./keeper-catalog.ts";
import { keeperHeartbeat, lastSeen } from "./keeper-heartbeat.ts";
import {
  approveStanding,
  keepersProject,
  standingGoal,
  turnOnKeeper,
} from "./keeper-jobs.ts";
import { keeperStates, saveKeeper, setTimeZone } from "./keeper-settings.ts";

export interface KeepersRouterOptions {
  db: Db;
  now: () => Date;
  limiter: RateLimiter;
}

const notFound = () => new HttpError(404, "not_found", "No such job.");

/** The brain named, or the caller's own; 404 unless the caller's person is a member. */
async function brainOf(
  db: DbOrTx,
  req: Request,
  workspaceId: string | undefined,
  write: boolean,
): Promise<string> {
  const actor = actorOf(req);
  const id = workspaceId ?? (await ownWorkspace(db, actor));
  const scope = await resolveScope(db, actor, { workspace_id: id });
  if (write) assertWriter(callContextOf(req), scope.role);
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
async function findJob(tx: DbOrTx, req: Request, taskId: string) {
  const [row] = await tx
    .select({ task: tasks, goal: goals })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(eq(tasks.id, taskId))
    .for("update", { of: tasks });
  if (!row) throw notFound();
  const scope = await resolveScope(tx, actorOf(req), {
    workspace_id: row.task.workspaceId,
  }).catch(() => {
    throw notFound();
  });
  const projectId = await keepersProject(tx, scope.workspaceId);
  if (row.task.projectId !== projectId) throw notFound();
  assertWriter(callContextOf(req), scope.role);
  if (row.task.status !== "pending") {
    throw new HttpError(409, "invalid_state", "This job is no longer waiting.");
  }
  return row;
}

const slugOf = (req: Request): KeeperSlug => {
  const parsed = KeeperSlugSchema.safeParse(req.params.slug);
  if (!parsed.success) throw new HttpError(404, "not_found", "No such Keeper.");
  return parsed.data;
};

export function keepersRouter(options: KeepersRouterOptions): Router {
  const { db, now } = options;
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);

  router.get("/", async (req, res) => {
    const q = parseRequest(KeepersQuerySchema, req.query);
    const ws = await brainOf(db, req, q.workspace_id, false);
    res.json(await view(db, ws, now()));
  });

  router.post("/heartbeat", limit, async (req, res) => {
    const body = parseRequest(HeartbeatRequestSchema, req.body ?? {});
    const t = now();
    const result = await db.transaction(async (tx) => {
      const ws = await brainOf(tx, req, body.workspace_id, true);
      return keeperHeartbeat(tx, actorOf(req), ws, t);
    });
    res.json(result);
  });

  router.post("/time-zone", requireHuman, limit, async (req, res) => {
    const body = parseRequest(TimeZoneRequestSchema, req.body);
    const ws = await brainOf(db, req, body.workspace_id, true);
    await setTimeZone(db, ws, body.time_zone);
    res.json(await view(db, ws, now()));
  });

  router.post("/:slug", requireHuman, limit, async (req, res) => {
    const keeper = slugOf(req);
    const change = parseRequest(KeeperSettingsUpdateSchema, req.body);
    const q = parseRequest(KeepersQuerySchema, req.query);
    const t = now();
    const actor = actorOf(req) as Actor & { kind: "human" };
    const ws = await db.transaction(async (tx) => {
      const ws = await brainOf(tx, req, q.workspace_id, true);
      await saveKeeper(tx, ws, keeper, change, actor.user_id, t);
      // On its own means the person said yes to this Keeper's standing goal (D65).
      if (change.mode === "auto") await turnOnKeeper(tx, actor, ws, keeper, t);
      const who = auditActor(actor);
      await writeAudit(tx, {
        workspaceId: ws,
        actor: who.actor,
        action: "keeper.settings",
        targetId: ws,
        details: { ...who.details, keeper, ...change },
      });
      return ws;
    });
    res.json(await view(db, ws, now()));
  });

  router.post("/jobs/:id/approve", requireHuman, limit, async (req, res) => {
    const id = validate(IdSchema, req.params.id);
    const t = now();
    const actor = actorOf(req) as Actor & { kind: "human" };
    const ws = await db.transaction(async (tx) => {
      const { task, goal } = await findJob(tx, req, id);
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
    res.json(await view(db, ws, now()));
  });

  router.post("/jobs/:id/skip", requireHuman, limit, async (req, res) => {
    const id = validate(IdSchema, req.params.id);
    const actor = actorOf(req);
    const ws = await db.transaction(async (tx) => {
      const { task } = await findJob(tx, req, id);
      await tx
        .delete(tasks)
        .where(and(eq(tasks.id, task.id), sql`${tasks.holderActor} is null`));
      const who = auditActor(actor);
      await writeAudit(tx, {
        workspaceId: task.workspaceId,
        actor: who.actor,
        action: "task.skip",
        targetId: task.id,
        details: { ...who.details, keeper: task.lane, title: task.title },
      });
      return task.workspaceId;
    });
    res.json(await view(db, ws, now()));
  });

  return router;
}
