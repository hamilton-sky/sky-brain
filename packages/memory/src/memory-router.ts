// `/api/v1/memories` and `/api/v1/entries` (BUILD-PLAN step 1). Reads, capture and comments are
// use cases in entry-use-cases.ts; the person-only writes stay here over their services. Check order: actor, body and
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
import { auditActor } from "@sky-brain/kernel/actor/keys";
import { actorOf } from "@sky-brain/kernel/actor/middleware";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import { requireHuman } from "@sky-brain/kernel/actor/require-human";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db } from "@sky-brain/db/client";
import { memories } from "@sky-brain/db/schema";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { validate } from "@sky-brain/kernel/http/validate";
import { IdSchema } from "@sky-brain/shared/scope";
import {
  boardWriteLimit,
  parseRequest,
  pathId,
} from "@sky-brain/kernel/http/request-checks";
import { type EntryRow, setTrust } from "./entries-service.ts";
import { entryUseCases } from "./entry-use-cases.ts";
import { reviseEntry } from "./revise.ts";
import { refreshLater, type Semantic } from "./embed/semantic.ts";
import { deleteComment, setResolved } from "./comments.ts";
import { memoryWire, ownWorkspace, workspaceRoles } from "./memories.ts";
import { entryWire } from "./wire.ts";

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

function human(actor: Actor): Actor & { kind: "human" } {
  if (actor.kind !== "human") {
    throw new HttpError(403, "humans_only", "Only a person can do this.");
  }
  return actor;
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

  router.post("/", requireHuman, limit, async (req, res) => {
    const body = parseRequest(MemoryCreateRequestSchema, req.body);
    const actor = actorOf(req);
    const workspaceId = body.workspace_id ?? (await ownWorkspace(db, actor));
    const role = (await workspaceRoles(db, actor, workspaceId)).get(
      workspaceId,
    )!;
    if (role !== "owner" && role !== "editor") {
      throw new HttpError(403, "role_cannot_write", "A viewer cannot write.");
    }
    const row = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(memories)
        .values({
          workspaceId,
          layer: body.layer,
          name: body.name,
          createdAt: now(),
        })
        .returning();
      const who = auditActor(actor);
      await writeAudit(tx, {
        workspaceId,
        actor: who.actor,
        action: "memory.create",
        targetId: created!.id,
        details: { layer: body.layer },
      });
      return created!;
    });
    res.status(201).json({ memory: memoryWire(row) });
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
    requireHuman,
    limit,
    async (req, res) => {
      const id = pathId(req);
      const commentId = validate(IdSchema, req.params.commentId);
      const { resolved } = parseRequest(CommentResolveRequestSchema, req.body);
      const comment = await setResolved(
        db,
        human(actorOf(req)),
        id,
        commentId,
        resolved,
        now(),
      );
      res.status(200).json({ comment });
    },
  );

  router.delete(
    "/:id/comments/:commentId",
    requireHuman,
    limit,
    async (req, res) => {
      const id = pathId(req);
      const commentId = validate(IdSchema, req.params.commentId);
      await deleteComment(db, human(actorOf(req)), id, commentId);
      res.status(204).end();
    },
  );

  router.post("/:id/versions", requireHuman, limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(ReviseRequestSchema, req.body);
    const row = await reviseEntry(db, human(actorOf(req)), id, body, now());
    res.status(201).json({ entry: entryWire(row, true) });
    refreshLater(semantic, db, row.workspaceId);
  });

  for (const [path, to] of [
    ["approve", "approved"],
    ["reject", "rejected"],
  ] as const) {
    router.post(`/:id/${path}`, requireHuman, limit, async (req, res) => {
      const row = await setTrust(db, human(actorOf(req)), pathId(req), to);
      res.status(200).json({ entry: entryWire(row, false) });
    });
  }

  return router;
}
