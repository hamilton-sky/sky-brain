// `/api/v1/approvals` (D31): ask for, list, read, approve and reject approval requests. The rules
// live in approvals-use-cases.ts; this router parses the request and sends the answer. Check
// order: actor; humans only (approve, reject); the board-write rate limit; request shape; then the
// use case.
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  ApprovalCreateRequestSchema,
  ApprovalDecideRequestSchema,
  ApprovalListQuerySchema,
} from "@sky-brain/shared/approvals";
import express, { type Router } from "express";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import type { Push } from "../push/push.ts";
import {
  boardWriteLimit,
  parseRequest,
  pathId,
} from "@sky-brain/kernel/http/request-checks";
import { approvalUseCases, refuseRunTokens } from "./approvals-use-cases.ts";

export interface ApprovalsRouterOptions {
  db: Db;
  now: () => Date;
  limiter: RateLimiter;
  /** Alerts the person when an agent asks. Default: none. */
  push?: Push;
  /** Kept entries are emitted here (the Keepers subscribe, D60). */
  events?: DomainEvents;
}

export function approvalsRouter({
  db,
  now,
  limiter,
  push,
  events,
}: ApprovalsRouterOptions): Router {
  const router = express.Router();
  const limit = boardWriteLimit(limiter);
  const uc = approvalUseCases({ db, push, events });

  router.post("/", limit, async (req, res) => {
    const body = parseRequest(ApprovalCreateRequestSchema, req.body);
    res.status(201).json(await uc.request(callContextOf(req), body, now()));
  });

  router.get("/", async (req, res) => {
    const ctx = callContextOf(req);
    refuseRunTokens(ctx);
    // `?since_hours=N` (D74): every request of the last N hours, answered or not.
    const { since_hours } = parseRequest(ApprovalListQuerySchema, req.query);
    res.status(200).json(await uc.list(ctx, since_hours, now()));
  });

  router.get("/:id", async (req, res) => {
    const id = pathId(req);
    res.status(200).json(await uc.get(callContextOf(req), id, now()));
  });

  const decision =
    (to: "approved" | "rejected"): express.RequestHandler =>
    async (req, res) => {
      // Approve may name a decision per item (D39); reject takes no body.
      const body =
        to === "approved"
          ? parseRequest(ApprovalDecideRequestSchema, req.body ?? {})
          : {};
      res
        .status(200)
        .json(
          await uc.decide(callContextOf(req), pathId(req), to, body, now()),
        );
    };
  router.post(
    "/:id/approve",
    requirePerson("approve"),
    limit,
    decision("approved"),
  );
  router.post(
    "/:id/reject",
    requirePerson("reject"),
    limit,
    decision("rejected"),
  );

  return router;
}
