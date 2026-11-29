// `/api/v1/memories` and `/api/v1/entries` (BUILD-PLAN step 1). Check order: actor, body and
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
import {
  captureEntry,
  type EntryRow,
  entryVersionsOf,
  findEntry,
  setTrust,
} from "./entries-service.ts";
import { reviseEntry } from "./revise.ts";
import { searchEntries } from "./search.ts";
import {
  queryEmbedding,
  refreshLater,
  type Semantic,
} from "./embed/semantic.ts";
import {
  addComment,
  commentsOf,
  deleteComment,
  setResolved,
} from "./comments.ts";
import {
  listMemories,
  memoryWire,
  ownWorkspace,
  workspaceRoles,
} from "./memories.ts";
import { packetFor } from "./packet.ts";
import { entryWire, versionWire } from "./wire.ts";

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

  router.get("/", async (req, res) => {
    const query = validate(MemoriesListQuerySchema, req.query);
    const rows = await listMemories(db, actorOf(req), query.workspace_id);
    res.status(200).json({ memories: rows.map(memoryWire) });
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

  router.post("/", limit, async (req, res) => {
    const body = parseRequest(CaptureRequestSchema, req.body);
    const actor = actorOf(req);
    const row = await captureEntry(db, actor, body, now());
    await onCaptured?.(actor, row).catch(() => undefined);
    res.status(201).json({ entry: entryWire(row, true) });
    refreshLater(semantic, db, row.workspaceId);
  });

  router.get("/", async (req, res) => {
    const query = validate(SearchQuerySchema, req.query);
    const actor = actorOf(req);
    const { vector, match } = await queryEmbedding(semantic, query.q);
    const hits = await searchEntries(db, actor, query, now(), {
      ...(vector ? { queryVector: vector } : {}),
    });
    // Entries written elsewhere (board reports, approvals) get their vectors here.
    const refreshIn =
      semantic.embedder && query.q !== undefined
        ? (query.workspace_id ?? (await ownWorkspace(db, actor)))
        : undefined;
    res.status(200).json({
      entries: hits.map((h) => ({
        ...entryWire(h.entry, false),
        rank: h.rank,
      })),
      match,
    });
    if (refreshIn) refreshLater(semantic, db, refreshIn);
  });

  // The context packet for any question (BOOK.md 13), in the caller's own brain by default.
  // Before "/:id", which would take "context" as an id.
  router.get("/context", async (req, res) => {
    const query = validate(ContextQuerySchema, req.query);
    const actor = actorOf(req);
    const workspaceId = query.workspace_id ?? (await ownWorkspace(db, actor));
    const { vector, match } = await queryEmbedding(semantic, query.q);
    res.status(200).json({
      context: await packetFor(
        db,
        actor,
        workspaceId,
        query.q,
        now(),
        vector,
        query.type,
      ),
      match,
    });
    refreshLater(semantic, db, workspaceId);
  });

  router.get("/:id", async (req, res) => {
    const { entry } = await findEntry(db, actorOf(req), pathId(req));
    const versions = await entryVersionsOf(db, entry.id);
    res.status(200).json({
      entry: entryWire(entry, true),
      versions: versions.map(versionWire),
      // The person's notes on the text, so the model reading it with `get` sees them too.
      comments: await commentsOf(db, entry),
    });
  });

  router.get("/:id/comments", async (req, res) => {
    const { entry } = await findEntry(db, actorOf(req), pathId(req));
    res.status(200).json({ comments: await commentsOf(db, entry) });
  });

  // Agents comment too (D45); resolving and deleting stay with people (hard rule 3).
  router.post("/:id/comments", limit, async (req, res) => {
    const id = pathId(req);
    const body = parseRequest(CommentCreateRequestSchema, req.body);
    const comment = await addComment(db, actorOf(req), id, body, now());
    res.status(201).json({ comment });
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
