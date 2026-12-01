// Memory use cases behind `/api/v1/memories`, `/api/v1/entries` and the memory tools (BUILD-PLAN
// step 1): list memories, capture, search, the context packet, read one entry, and comment. The
// person-only writes (create a memory, revise, approve, reject, resolve or delete a comment) are
// in the router behind `requireHuman`, over the services they call.
import type { Actor } from "@sky-brain/shared/actor";
import type { CommentCreateRequest } from "@sky-brain/shared/comments";
import type {
  CaptureRequest,
  ContextQuery,
  SearchQuery,
} from "@sky-brain/shared/memory";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import {
  captureEntry,
  entryVersionsOf,
  findEntry,
  type EntryRow,
} from "./entries-service.ts";
import { searchEntries } from "./search.ts";
import {
  queryEmbedding,
  refreshLater,
  type Semantic,
} from "./embed/semantic.ts";
import { addComment, commentsOf } from "./comments.ts";
import { listMemories, memoryWire, ownWorkspace } from "./memories.ts";
import { packetFor } from "./packet.ts";
import { entryWire, versionWire } from "./wire.ts";

export interface EntryUseCaseOptions {
  db: Db;
  /** The embedder and the after-response runner (D47); without them search is words only. */
  semantic?: Semantic | undefined;
  /**
   * Called after each capture is stored (D60: the app queues the Secretary). Memory cannot import
   * the board (docs/PACKAGES.md), so the app passes it in; a failure here never fails the capture.
   */
  onCaptured?: ((actor: Actor, entry: EntryRow) => Promise<void>) | undefined;
}

export function entryUseCases({
  db,
  semantic = {},
  onCaptured,
}: EntryUseCaseOptions) {
  return {
    async listMemories(ctx: CallContext, workspaceId: string | undefined) {
      const rows = await listMemories(db, ctx.actor, workspaceId);
      return { memories: rows.map(memoryWire) };
    },

    async capture(ctx: CallContext, body: CaptureRequest, t: Date) {
      const row = await captureEntry(db, ctx.actor, body, t);
      await onCaptured?.(ctx.actor, row).catch(() => undefined);
      refreshLater(semantic, db, row.workspaceId);
      return { entry: entryWire(row, true) };
    },

    async search(ctx: CallContext, query: SearchQuery, t: Date) {
      const { actor } = ctx;
      const { vector, match } = await queryEmbedding(semantic, query.q);
      const hits = await searchEntries(db, actor, query, t, {
        ...(vector ? { queryVector: vector } : {}),
      });
      // Entries written elsewhere (board reports, approvals) get their vectors here.
      if (semantic.embedder && query.q !== undefined) {
        refreshLater(
          semantic,
          db,
          query.workspace_id ?? (await ownWorkspace(db, actor)),
        );
      }
      return {
        entries: hits.map((h) => ({
          ...entryWire(h.entry, false),
          rank: h.rank,
        })),
        match,
      };
    },

    /** The context packet for any question (BOOK.md 13), in the caller's own brain by default. */
    async context(ctx: CallContext, query: ContextQuery, t: Date) {
      const { actor } = ctx;
      const workspaceId = query.workspace_id ?? (await ownWorkspace(db, actor));
      const { vector, match } = await queryEmbedding(semantic, query.q);
      const context = await packetFor(
        db,
        actor,
        workspaceId,
        query.q,
        t,
        vector,
        query.type,
      );
      refreshLater(semantic, db, workspaceId);
      return { context, match };
    },

    async get(ctx: CallContext, id: string) {
      const { entry } = await findEntry(db, ctx.actor, id);
      const versions = await entryVersionsOf(db, entry.id);
      return {
        entry: entryWire(entry, true),
        versions: versions.map(versionWire),
        // The person's notes on the text, so the model reading it with `get` sees them too.
        comments: await commentsOf(db, entry),
      };
    },

    async comments(ctx: CallContext, id: string) {
      const { entry } = await findEntry(db, ctx.actor, id);
      return { comments: await commentsOf(db, entry) };
    },

    /** Agents comment too (D45); resolving and deleting stay with people (hard rule 3). */
    async comment(
      ctx: CallContext,
      id: string,
      body: CommentCreateRequest,
      t: Date,
    ) {
      return { comment: await addComment(db, ctx.actor, id, body, t) };
    },
  };
}
