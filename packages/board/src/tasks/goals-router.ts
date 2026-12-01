// `/api/v1/goals` (cloud-task-board spec.md Routes): create a draft, list, get, and the
// human-only approve, cancel, release, archive, unarchive and send-to-long-term (D60). The rules
// live in goal-use-cases.ts and add-tasks.ts; this router parses the request and sends the answer.
// Check order: actor, body and verb (app); humans only (approve, cancel, release, archive,
// unarchive, send-to-long-term, detach); the board-write rate limit (every write); request shape
// and size caps; then the use case.
import { IdSchema } from "@sky-brain/shared/scope";
import { AttachDocumentRequestSchema } from "@sky-brain/shared/goal-docs";
import {
  GoalCreateRequestSchema,
  GoalsListQuerySchema,
  TasksAddRequestSchema,
} from "@sky-brain/shared/tasks";
import express, { type RequestHandler, type Router } from "express";
import type { Actor } from "@sky-brain/shared/actor";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import {
  boardWriteLimit,
  parseRequest,
  pathId,
} from "@sky-brain/kernel/http/request-checks";
import { validate } from "@sky-brain/kernel/http/validate";
import { addTasks } from "./add-tasks.ts";
import { sendToLongTerm, setArchived } from "./goal-archive.ts";
import {
  attachGoalDocument,
  changeGoal,
  detachGoalDocument,
  getGoal,
  listProjectGoals,
  proposeGoal,
  type GoalAction,
  type GoalChange,
} from "./goal-use-cases.ts";
import { approveGoal, cancelGoal, releaseGoal } from "./goals-service.ts";
import type { GoalRow } from "./wire.ts";

export interface GoalsRouterOptions {
  db: Db;
  now: () => Date;
  /** The one board-write limiter `createApp` shares between the board's routers. */
  limiter: RateLimiter;
}

export function goalsRouter(options: GoalsRouterOptions): Router {
  const { db, now } = options;
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);

  router.post("/", limit, async (req, res) => {
    const body = parseRequest(GoalCreateRequestSchema, req.body);
    res
      .status(201)
      .json(await proposeGoal(db, callContextOf(req), body, now()));
  });

  router.get("/", async (req, res) => {
    const query = validate(GoalsListQuerySchema, req.query);
    res
      .status(200)
      .json(
        await listProjectGoals(db, callContextOf(req), query.project_id, now()),
      );
  });

  router.get("/:id", async (req, res) => {
    const id = pathId(req);
    res.status(200).json(await getGoal(db, callContextOf(req), id, now()));
  });

  /** A human writer's change to one goal, with the goal row locked. */
  const humanWrite = (
    action: GoalAction,
    change: (
      tx: DbOrTx,
      actor: Actor,
      goal: GoalRow,
      t: Date,
    ) => Promise<GoalChange>,
  ): RequestHandler[] => [
    requirePerson(action),
    limit,
    async (req, res) => {
      const id = pathId(req);
      const ctx = callContextOf(req);
      const t = now();
      res
        .status(200)
        .json(
          await changeGoal(db, ctx, id, t, action, (tx, goal) =>
            change(tx, ctx.actor, goal, t),
          ),
        );
    },
  ];

  router.post("/:id/tasks", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(TasksAddRequestSchema, req.body);
    res
      .status(201)
      .json(await addTasks(db, callContextOf(req), id, body, now()));
  });

  /** Attach an entry the caller may read to a goal; people and agents who may write. */
  router.post("/:id/documents", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(AttachDocumentRequestSchema, req.body);
    res
      .status(200)
      .json(
        await attachGoalDocument(
          db,
          callContextOf(req),
          id,
          body.entry_id,
          now(),
        ),
      );
  });

  /** Only a person removes a document from a goal; the entry itself stays. */
  router.delete(
    "/:id/documents/:entryId",
    requirePerson("delete"),
    limit,
    async (req, res) => {
      const id = pathId(req);
      const entryId = validate(IdSchema, req.params.entryId);
      await detachGoalDocument(db, callContextOf(req), id, entryId);
      res.status(204).end();
    },
  );

  router.post(
    "/:id/approve",
    humanWrite("approve", (tx, actor, goal, t) =>
      approveGoal(tx, actor, goal, t),
    ),
  );
  router.post(
    "/:id/cancel",
    humanWrite("change_goal", async (tx, actor, goal, t) => ({
      goal: await cancelGoal(tx, actor, goal, t),
    })),
  );
  router.post(
    "/:id/archive",
    humanWrite("change_goal", async (tx, actor, goal, t) => ({
      goal: await setArchived(tx, actor, goal, true, t),
    })),
  );
  router.post(
    "/:id/unarchive",
    humanWrite("change_goal", async (tx, actor, goal, t) => ({
      goal: await setArchived(tx, actor, goal, false, t),
    })),
  );
  /** Queues the Librarian to file a done goal in Long-term memory (D60). */
  router.post(
    "/:id/send-to-long-term",
    humanWrite("change_goal", async (tx, actor, goal, t) => ({
      goal,
      keeper_job: await sendToLongTerm(tx, actor, goal, t),
    })),
  );
  router.post(
    "/:id/release",
    humanWrite("change_goal", async (tx, actor, goal, t) => ({
      goal: await releaseGoal(tx, actor, goal, t),
    })),
  );

  return router;
}
