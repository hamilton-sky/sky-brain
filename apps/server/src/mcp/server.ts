// The MCP server factory: one fresh McpServer per request (createMcpHandler), with the tools
// the caller may use: the book (book-tool.ts), whoami, the board tools (board-tools.ts), the
// memory tools (memory-tools.ts), context (context-tool.ts) and the approval tools
// (approval-tools.ts), bound to the caller's actor; each description carries its guide
// (tool-guides.ts) and the server sends short instructions that point at the book.
import { AsyncLocalStorage } from "node:async_hooks";
import {
  ActorSchema,
  AgentProfileRefSchema,
  type Actor,
} from "@sky-brain/shared/actor";
import { z } from "zod";
import {
  McpServer,
  type McpRequestContext,
} from "@modelcontextprotocol/server";
import type { Db } from "@sky-brain/db/client";
import {
  createRateLimiter,
  type RateLimiter,
} from "@sky-brain/kernel/guards/ratelimit";
import type { Push } from "@sky-brain/approvals/push/push";
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import { registerApprovalTools } from "./approval-tools.ts";
import { boardDispatcher, type BoardCall } from "./board-dispatch.ts";
import { registerBoardTools } from "./board-tools.ts";
import { registerBookTool, serverInstructions } from "./book-tool.ts";
import { registerContextTool } from "./context-tool.ts";
import { registerEverydayTools } from "./everyday-tools.ts";
import { hatLens, type CallFor } from "./hat-lens.ts";
import { registerMemoryTools } from "./memory-tools.ts";
import { addGuidesOnRegister } from "./tool-guides.ts";
import { registerRoleTool } from "./role-tool.ts";
import { addRoleOnRegister, signAs, type AppSigning } from "./role-signing.ts";
import { registerWhoami } from "./whoami.ts";

export interface McpServerOptions {
  now?: () => Date;
  /** The board-write limiter; `createApp` passes the one its REST routes use. */
  limiter?: RateLimiter;
  /** The origin approval links point at. Default: `http://localhost:3000`. */
  publicUrl?: string;
  /** Alerts for approval requests. Default: none. */
  push?: Push;
  /** Hybrid search (D47) for search, context and claim. Default: words only. */
  semantic?: Semantic;
  /**
   * The brain book's parts (BOOK.md 11 step 1), all on by default. The book bench turns them
   * off to compare arms; nothing else should.
   */
  book?: { guides?: boolean; book?: boolean; context?: boolean };
}

export function mcpServerFactory(db: Db, options: McpServerOptions = {}) {
  const now = options.now ?? (() => new Date());
  const limiter =
    options.limiter ?? createRateLimiter({ now: () => now().getTime() });
  const board = boardDispatcher({
    db,
    now,
    limiter,
    ...(options.push ? { push: options.push } : {}),
    ...(options.semantic ? { semantic: options.semantic } : {}),
  });
  return (ctx: McpRequestContext): McpServer => {
    // route.ts only calls the handler with a verified actor; check it again rather than trust it.
    const actor = ActorSchema.parse(ctx.authInfo?.extra?.actor);
    const app = appSigning(actor, ctx.authInfo?.extra?.app);
    const parts = { guides: true, book: true, context: true, ...options.book };
    const server = new McpServer(
      { name: "sky-brain", version: "0.0.0" },
      parts.book ? { instructions: serverInstructions(parts.context) } : {},
    );
    if (parts.guides) addGuidesOnRegister(server, parts.context);
    // A write tool's handler runs signed as the role its call names (D69); every call it makes
    // reads that signer, so the REST routes see the role as the author.
    const signer = new AsyncLocalStorage<Actor>();
    addRoleOnRegister(server, (slug) => signAs(db, actor, app, slug), signer);
    const current = () => signer.getStore() ?? actor;
    const call: BoardCall = (method, path, body) =>
      board.forActor(current())(method, path, body);
    if (parts.book) registerBookTool(server, call, actor);
    registerWhoami(server, db, actor, app);
    registerRoleTool(server, db, actor, app);
    const callFor: CallFor = (hat) =>
      hatLens(db, current(), (a) => board.forActor(a))(hat);
    registerBoardTools(server, call, callFor);
    registerEverydayTools(server, call, callFor);
    registerMemoryTools(server, callFor);
    if (parts.context) registerContextTool(server, callFor);
    registerApprovalTools(
      server,
      call,
      options.publicUrl ?? "http://localhost:3000",
    );
    return server;
  };
}

const AppSigningSchema = z.object({
  clientAgentId: z.string().min(1),
  roles: z.array(AgentProfileRefSchema),
});

/**
 * What route.ts found in the person's bindings for this app. Without it (an older caller), the
 * app's signature is the actor's own, minus a fixed role.
 */
function appSigning(actor: Actor, raw: unknown): AppSigning {
  const parsed = AppSigningSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  if (actor.kind !== "agent") return { clientAgentId: "", roles: [] };
  const { profile } = actor;
  return profile
    ? {
        clientAgentId: actor.agent_id.slice(0, -(profile.slug.length + 1)),
        roles: [profile],
      }
    : { clientAgentId: actor.agent_id, roles: [] };
}
