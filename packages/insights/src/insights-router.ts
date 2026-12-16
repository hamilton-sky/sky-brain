// `/api/v1/insights` (D82): the brain's health report for the home screen. The rules live in the
// use cases; this router parses the request and sends the answer. Members read; nothing here writes.
import { HealthQuerySchema } from "@sky-brain/shared/health";
import express, { type Router } from "express";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import type { Db } from "@sky-brain/db/client";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { healthReport } from "./health/health.ts";

export interface InsightsRouterOptions {
  db: Db;
  now: () => Date;
}

export function insightsRouter({ db, now }: InsightsRouterOptions): Router {
  const router = express.Router();

  router.get("/health", async (req, res) => {
    const q = parseRequest(HealthQuerySchema, req.query);
    res.json(await healthReport(db, callContextOf(req), q.workspace_id, now()));
  });

  return router;
}
