// `/api/v1/insights` (D82, D83): the brain's health report, a project's resume briefing and its
// handoffs. The rules live in the use cases; this router parses the request and sends the answer.
// Members read; leaving a handoff takes the board-write rate limit and a writer of the project.
import { HealthQuerySchema } from "@sky-brain/shared/health";
import {
  HandoffRequestSchema,
  ResumeQuerySchema,
} from "@sky-brain/shared/handoffs";
import {
  DecisionsQuerySchema,
  RelateRequestSchema,
  RelationDecideSchema,
} from "@sky-brain/shared/relations";
import { IdSchema } from "@sky-brain/shared/scope";
import express, { type Router } from "express";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import { validate } from "@sky-brain/kernel/http/validate";
import { decisionsView } from "@sky-brain/memory/relations/decisions";
import { decideRelation, relate } from "@sky-brain/memory/relations/relations";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import {
  boardWriteLimit,
  parseRequest,
} from "@sky-brain/kernel/http/request-checks";
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import { entryUseCases } from "@sky-brain/memory/entry-use-cases";
import { leaveHandoff } from "@sky-brain/board/handoffs/handoffs";
import {
  BriefingQuerySchema,
  PerformanceQuerySchema,
} from "@sky-brain/shared/briefing";
import { briefing } from "./briefing/briefing.ts";
import { agentPerformance } from "./briefing/performance.ts";
import { healthReport } from "./health/health.ts";
import { resume } from "./resume/resume.ts";

export interface InsightsRouterOptions {
  db: Db;
  now: () => Date;
  limiter: RateLimiter;
  semantic?: Semantic;
}

export function insightsRouter(options: InsightsRouterOptions): Router {
  const { db, now } = options;
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);
  const entries = entryUseCases({ db, semantic: options.semantic });

  router.get("/health", async (req, res) => {
    const q = parseRequest(HealthQuerySchema, req.query);
    res.json(await healthReport(db, callContextOf(req), q.workspace_id, now()));
  });

  router.get("/resume", async (req, res) => {
    const q = parseRequest(ResumeQuerySchema, req.query);
    res.json(
      await resume(db, callContextOf(req), q, now(), (c, query, t) =>
        entries.search(c, query, t),
      ),
    );
  });

  router.post("/handoffs", limit, async (req, res) => {
    const body = parseRequest(HandoffRequestSchema, req.body ?? {});
    res
      .status(201)
      .json(await leaveHandoff(db, callContextOf(req), body, now()));
  });

  router.get("/briefing", async (req, res) => {
    const q = parseRequest(BriefingQuerySchema, req.query);
    res.json(await briefing(db, callContextOf(req), q, now()));
  });

  router.get("/agents", async (req, res) => {
    const q = parseRequest(PerformanceQuerySchema, req.query);
    res.json(await agentPerformance(db, callContextOf(req), q, now()));
  });

  router.get("/decisions", async (req, res) => {
    const q = parseRequest(DecisionsQuerySchema, req.query);
    res.json(await decisionsView(db, callContextOf(req), q, now()));
  });

  router.post("/relations", limit, async (req, res) => {
    const body = parseRequest(RelateRequestSchema, req.body ?? {});
    res.status(201).json(await relate(db, callContextOf(req), body, now()));
  });

  router.post(
    "/relations/:id/decide",
    requirePerson("approve"),
    limit,
    async (req, res) => {
      const id = validate(IdSchema, req.params.id);
      const body = parseRequest(RelationDecideSchema, req.body ?? {});
      res.json(
        await decideRelation(db, callContextOf(req), id, body.decision, now()),
      );
    },
  );

  return router;
}
