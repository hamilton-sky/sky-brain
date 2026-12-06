// Memory use cases behind `/api/v1/memories`, `/api/v1/entries` and the memory tools: list
// memories, capture, search, the context packet, read one entry, and comment; and the person-only
// writes (create a memory, revise, approve, reject, resolve or delete a comment), each of which
// asks the policy first (kernel/policy).
import type { CommentCreateRequest } from "@sky-brain/shared/comments";
import type {
  CaptureRequest,
  ContextQuery,
  MemoryCreateRequest,
  ReviseRequest,
  SearchQuery,
} from "@sky-brain/shared/memory";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import { personFor } from "@sky-brain/kernel/policy/policy";
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  captureEntry,
  entryVersionsOf,
  findEntry,
  setTrust,
} from "./entries-service.ts";
import { createMemory } from "./memory-create.ts";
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
import { listMemories, memoryWire, defaultWorkspace } from "./memories.ts";
import { packetFor } from "./packet.ts";
import { entryResponse, entryWireFor, versionWire } from "./wire.ts";

export interface EntryUseCaseOptions {
  db: Db;
  /** The embedder and the after-response runner (D47); without them search is words only. */
  semantic?: Semantic | undefined;
  /**
   * Each stored capture is emitted here as `entry_captured` (D60: the Keepers subscribe). Memory
   * cannot import the board (docs/PACKAGES.md); a failing subscriber never fails the capture.
   */
  events?: DomainEvents | undefined;
}

export function entryUseCases({
  db,
  semantic = {},
  events,
}: EntryUseCaseOptions) {
  return {
    async listMemories(ctx: CallContext, workspaceId: string | undefined) {
      const rows = await listMemories(db, ctx.actor, workspaceId);
      return { memories: rows.map(memoryWire) };
    },

    async capture(ctx: CallContext, body: CaptureRequest, t: Date) {
      const row = await captureEntry(db, ctx.actor, body, t);
      if (events) {
        await db
          .transaction((tx) =>
            events.emit(
              tx,
              { type: "entry_captured", actor: ctx.actor, entry: row },
              t,
            ),
          )
          .catch(() => undefined);
      }
      refreshLater(semantic, db, row.workspaceId);
      return entryResponse(db, ctx.actor, row, true);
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
          query.workspace_id ?? (await defaultWorkspace(db, actor)),
        );
      }
      const render = await entryWireFor(
        db,
        actor,
        hits.map(({ entry }) => entry),
      );
      return {
        entries: hits.map((h) => ({
          ...render(h.entry, false),
          rank: h.rank,
        })),
        match,
      };
    },

    /** The context packet for any question (BOOK.md 13), in the caller's own brain by default. */
    async context(ctx: CallContext, query: ContextQuery, t: Date) {
      const { actor } = ctx;
      const workspaceId =
        query.workspace_id ?? (await defaultWorkspace(db, actor));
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
      const versions = await entryVersionsOf(db, ctx.actor, entry.id);
      return {
        ...(await entryResponse(db, ctx.actor, entry, true)),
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

    async createMemory(ctx: CallContext, body: MemoryCreateRequest, t: Date) {
      const actor = personFor(ctx.actor, "create_memory");
      return { memory: memoryWire(await createMemory(db, actor, body, t)) };
    },

    async revise(ctx: CallContext, id: string, body: ReviseRequest, t: Date) {
      const actor = personFor(ctx.actor, "revise");
      const row = await reviseEntry(db, actor, id, body, t);
      refreshLater(semantic, db, row.workspaceId);
      return entryResponse(db, ctx.actor, row, true);
    },

    /** Approve or reject an entry. */
    async decide(ctx: CallContext, id: string, to: "approved" | "rejected") {
      const actor = personFor(
        ctx.actor,
        to === "approved" ? "approve" : "reject",
      );
      const row = await setTrust(db, actor, id, to);
      return entryResponse(db, actor, row, false);
    },

    async resolveComment(
      ctx: CallContext,
      id: string,
      commentId: string,
      resolved: boolean,
      t: Date,
    ) {
      const actor = personFor(ctx.actor, "resolve_comment");
      return {
        comment: await setResolved(db, actor, id, commentId, resolved, t),
      };
    },

    async deleteComment(ctx: CallContext, id: string, commentId: string) {
      await deleteComment(db, personFor(ctx.actor, "delete"), id, commentId);
    },
  };
}
