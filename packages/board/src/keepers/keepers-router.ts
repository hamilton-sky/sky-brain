// `/api/v1/keepers` (D65): the Schedules page and the heartbeat. The rules live in
// keepers-use-cases.ts; this router parses the request and sends the answer. Check order: actor
// (app); humans only (all but the read and the heartbeat); the board-write rate limit; request
// shape; then the use case.
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import { KeeperSettingsUpdateSchema } from "@sky-brain/shared/keeper-schedule";
import {
  HeartbeatRequestSchema,
  KeepersQuerySchema,
  TimeZoneRequestSchema,
} from "@sky-brain/shared/keepers";
import { IdSchema } from "@sky-brain/shared/scope";
import express, { type Router } from "express";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import {
  boardWriteLimit,
  parseRequest,
} from "@sky-brain/kernel/http/request-checks";
import { validate } from "@sky-brain/kernel/http/validate";
import {
  approveJob,
  changeKeeper,
  changeTimeZone,
  heartbeat,
  keeperSlugOf,
  keepersView,
  skipJob,
} from "./keepers-use-cases.ts";

export interface KeepersRouterOptions {
  db: Db;
  now: () => Date;
  limiter: RateLimiter;
  /** Jobs that ask the person are emitted here (the app pushes them, D65). */
  events?: DomainEvents;
}

export function keepersRouter(options: KeepersRouterOptions): Router {
  const { db, now } = options;
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);

  router.get("/", async (req, res) => {
    const q = parseRequest(KeepersQuerySchema, req.query);
    res.json(await keepersView(db, callContextOf(req), q.workspace_id, now()));
  });

  router.post("/heartbeat", limit, async (req, res) => {
    const body = parseRequest(HeartbeatRequestSchema, req.body ?? {});
    res.json(
      await heartbeat(
        db,
        callContextOf(req),
        body.workspace_id,
        now(),
        options.events,
      ),
    );
  });

  router.post(
    "/time-zone",
    requirePerson("settings"),
    limit,
    async (req, res) => {
      const body = parseRequest(TimeZoneRequestSchema, req.body);
      res.json(
        await changeTimeZone(
          db,
          callContextOf(req),
          body.workspace_id,
          body.time_zone,
          now,
        ),
      );
    },
  );

  router.post("/:slug", requirePerson("settings"), limit, async (req, res) => {
    const keeper = keeperSlugOf(req.params.slug);
    const change = parseRequest(KeeperSettingsUpdateSchema, req.body);
    const q = parseRequest(KeepersQuerySchema, req.query);
    res.json(
      await changeKeeper(
        db,
        callContextOf(req),
        keeper,
        change,
        q.workspace_id,
        now,
      ),
    );
  });

  router.post(
    "/jobs/:id/approve",
    requirePerson("approve"),
    limit,
    async (req, res) => {
      const id = validate(IdSchema, req.params.id);
      res.json(await approveJob(db, callContextOf(req), id, now));
    },
  );

  router.post(
    "/jobs/:id/skip",
    requirePerson("reject"),
    limit,
    async (req, res) => {
      const id = validate(IdSchema, req.params.id);
      res.json(await skipJob(db, callContextOf(req), id, now));
    },
  );

  return router;
}
