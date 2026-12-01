// `/api/v1/memories` and `/api/v1/entries` (BUILD-PLAN step 1). Reads, capture and comments are
// use cases in entry-use-cases.ts; this router parses the request and sends the answer. Check order: actor, body and
// verb (app; run tokens have no verb for these routes, so they are refused); humans only
// (create memory, revise, approve, reject); the write rate limit; request shape and size caps;
// target and membership (404); role and layer (403); state (409); secrets (422); quarantine.
import type { Actor } from "@sky-brain/shared/actor";
import {
  CommentCreateRequestSchema,
  CommentResolveRequestSchema,
} from "@sky-brain/shared/comments";
import {
  CaptureRequestSchema,
  ContextQuerySchema,
  MemoriesListQuerySchema,
  MemoryCreateRequestSchema,
  ReviseRequestSchema,
  SearchQuerySchema,
} from "@sky-brain/shared/memory";
import express, { type Router } from "express";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { validate } from "@sky-brain/kernel/http/validate";
import { IdSchema } from "@sky-brain/shared/scope";
import {
  boardWriteLimit,
  parseRequest,
  pathId,
} from "@sky-brain/kernel/http/request-checks";
import type { EntryRow } from "./entries-service.ts";
import { entryUseCases } from "./entry-use-cases.ts";
import type { Semantic } from "./embed/semantic.ts";

export interface MemoryRouterOptions {
  db: Db;
  now: () => Date;
  limiter: RateLimiter;
  /** The embedder and the after-response runner (D47); without them search is words only. */
  semantic?: Semantic;
  /**
   * Called after each capture is stored (D60: the app queues the Secretary). Memory cannot import
   * the board (docs/PACKAGES.md), so the app passes it in; a failure here never fails the capture.
   */
  onCaptured?: (actor: Actor, entry: EntryRow) => Promise<void>;
}

export function memoriesRouter({
  db,
  now,
  limiter,
}: MemoryRouterOptions): Router {
  const limit = boardWriteLimit(limiter);
  const router = express.Router();
  const uc = entryUseCases({ db });

  router.get("/", async (req, res) => {
    const query = validate(MemoriesListQuerySchema, req.query);
    res
      .status(200)
      .json(await uc.listMemories(callContextOf(req), query.workspace_id));
  });

  router.post("/", requirePerson("create_memory"), limit, async (req, res) => {
    const body = parseRequest(MemoryCreateRequestSchema, req.body);
    res
      .status(201)
      .json(await uc.createMemory(callContextOf(req), body, now()));
  });

  return router;
}

export function entriesRouter({
  db,
  now,
  limiter,
  semantic = {},
  onCaptured,
}: MemoryRouterOptions): Router {
  const limit = boardWriteLimit(limiter);
  const router = express.Router();

  const uc = entryUseCases({ db, semantic, onCaptured });

  router.post("/", limit, async (req, res) => {
    const body = parseRequest(CaptureRequestSchema, req.body);
    res.status(201).json(await uc.capture(callContextOf(req), body, now()));
  });

  router.get("/", async (req, res) => {
    const query = validate(SearchQuerySchema, req.query);
    res.status(200).json(await uc.search(callContextOf(req), query, now()));
  });

  // Before "/:id", which would take "context" as an id.
  router.get("/context", async (req, res) => {
    const query = validate(ContextQuerySchema, req.query);
    res.status(200).json(await uc.context(callContextOf(req), query, now()));
  });

  router.get("/:id", async (req, res) => {
    res.status(200).json(await uc.get(callContextOf(req), pathId(req)));
  });

  router.get("/:id/comments", async (req, res) => {
    res.status(200).json(await uc.comments(callContextOf(req), pathId(req)));
  });

  router.post("/:id/comments", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(CommentCreateRequestSchema, req.body);
    res.status(201).json(await uc.comment(callContextOf(req), id, body, now()));
  });

  router.post(
    "/:id/comments/:commentId/resolve",
    requirePerson("resolve_comment"),
    limit,
    async (req, res) => {
      const id = pathId(req);
      const commentId = validate(IdSchema, req.params.commentId);
      const { resolved } = parseRequest(CommentResolveRequestSchema, req.body);
      res
        .status(200)
        .json(
          await uc.resolveComment(
            callContextOf(req),
            id,
            commentId,
            resolved,
            now(),
          ),
        );
    },
  );

  router.delete(
    "/:id/comments/:commentId",
    requirePerson("delete"),
    limit,
    async (req, res) => {
      const id = pathId(req);
      const commentId = validate(IdSchema, req.params.commentId);
      await uc.deleteComment(callContextOf(req), id, commentId);
      res.status(204).end();
    },
  );

  router.post(
    "/:id/versions",
    requirePerson("revise"),
    limit,
    async (req, res) => {
      const id = pathId(req);
      const body = parseRequest(ReviseRequestSchema, req.body);
      res
        .status(201)
        .json(await uc.revise(callContextOf(req), id, body, now()));
    },
  );

  for (const [path, to] of [
    ["approve", "approved"],
    ["reject", "rejected"],
  ] as const) {
    router.post(
      `/:id/${path}`,
      requirePerson(path),
      limit,
      async (req, res) => {
        res
          .status(200)
          .json(await uc.decide(callContextOf(req), pathId(req), to));
      },
    );
  }

  return router;
}
