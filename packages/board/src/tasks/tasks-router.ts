// `/api/v1/tasks` (cloud-task-board spec.md Routes): the ready list, get one task, the claim,
// renew, release, done and fail, and the human-only release-text. The rules live in the use
// cases (ready.ts, claim.ts, report.ts, task-text-release.ts); this router only parses the
// request and writes the answer. Check order: actor, body and verb (app); humans only
// (release-text); the board-write rate limit (every POST); the path id and body shape; then the
// use case.
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  ClaimRequestSchema,
  DoneRequestSchema,
  FailRequestSchema,
  LeaseRequestSchema,
  ReadyQuerySchema,
} from "@sky-brain/shared/tasks";
import express, { type Router } from "express";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import {
  boardWriteLimit,
  parseRequest,
  pathId,
} from "@sky-brain/kernel/http/request-checks";
import { validate } from "@sky-brain/kernel/http/validate";
import { assertRunScope } from "@sky-brain/kernel/run-tokens/run-scope";
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import { claimTask } from "./claim.ts";
import { listReady } from "./ready.ts";
import { reportTasks } from "./report.ts";
import { releaseTaskText } from "./task-text-release.ts";
import { dependsOn, findTask } from "./task-lookup.ts";
import { toWireTask } from "./wire.ts";

export interface TasksRouterOptions {
  db: Db;
  now: () => Date;
  /** The one board-write limiter `createApp` shares between the board's routers. */
  limiter: RateLimiter;
  /** The embedder for the claim's context packet (hybrid search, D47). */
  semantic?: Semantic;
  /** Done tasks and lessons are emitted here (the Keepers subscribe, D60). */
  events?: DomainEvents;
}

export function tasksRouter(options: TasksRouterOptions): Router {
  const { db, now } = options;
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);
  const report = reportTasks(db, options.events);

  // Before `/:id`, which would read `ready` as a task id.
  router.get("/ready", async (req, res) => {
    const query = validate(ReadyQuerySchema, req.query);
    res.status(200).json(await listReady(db, callContextOf(req), query, now()));
  });

  router.get("/:id", async (req, res) => {
    const id = pathId(req);
    const ctx = callContextOf(req);
    const { task } = await findTask(db, ctx.actor, id);
    assertRunScope(ctx, task);
    res
      .status(200)
      .json({ task: toWireTask(task, await dependsOn(db, task.id), now()) });
  });

  router.post("/:id/claim", limit, async (req, res) => {
    const id = pathId(req);
    const { branch } = parseRequest(ClaimRequestSchema, req.body ?? {});
    const ctx = callContextOf(req);
    res
      .status(200)
      .json(
        await claimTask(
          db,
          ctx,
          { id, branch: branch ?? null },
          now(),
          options.semantic,
        ),
      );
  });

  router.post("/:id/renew", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(LeaseRequestSchema, req.body ?? {});
    res
      .status(200)
      .json(await report.renew(callContextOf(req), id, body, now()));
  });
  router.post("/:id/release", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(LeaseRequestSchema, req.body ?? {});
    res
      .status(200)
      .json(await report.release(callContextOf(req), id, body, now()));
  });
  router.post("/:id/done", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(DoneRequestSchema, req.body ?? {});
    res
      .status(200)
      .json(await report.done(callContextOf(req), id, body, now()));
  });
  router.post("/:id/fail", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(FailRequestSchema, req.body ?? {});
    res
      .status(200)
      .json(await report.fail(callContextOf(req), id, body, now()));
  });

  router.post(
    "/:id/release-text",
    requirePerson("release_text"),
    limit,
    async (req, res) => {
      res
        .status(200)
        .json(
          await releaseTaskText(db, callContextOf(req), pathId(req), now()),
        );
    },
  );

  return router;
}
