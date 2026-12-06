// The use cases the MCP tools call, bound to one caller. A tool calls a use case directly with the
// caller's verified actor (from the bearer JWT, never from the arguments), so it gets exactly the
// checks a REST route gets: membership, role, humans only, run scope, secrets, quarantine and
// state live in the use case; the board-write rate limit and the error shape are applied here the
// way the routers apply them. There is no HTTP inside the process.
import type { Actor } from "@sky-brain/shared/actor";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { actorKey } from "@sky-brain/kernel/actor/keys";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { errorResponse } from "@sky-brain/kernel/http/error-handler";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import type { Push } from "@sky-brain/approvals/push/push";
import { approvalUseCases } from "@sky-brain/approvals/approvals/approvals-use-cases";
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import { entryUseCases } from "@sky-brain/memory/entry-use-cases";
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import { reportTasks } from "@sky-brain/board/tasks/report";

/** What a use case answered: 200 and its result, or the error's status and JSON body. */
export interface BoardResponse {
  status: number;
  /** The result, or `{ error: { code, message, ... } }`. */
  body: unknown;
}

/** Runs one use case as the bound caller. `write` takes from the board-write rate limit first. */
export type Run = <T>(
  useCase: (ctx: CallContext) => Promise<T>,
  options?: {
    write?: boolean;
    role?: string | undefined;
    hat?: string | undefined;
  },
) => Promise<BoardResponse>;

export interface CoreOptions {
  db: Db;
  now: () => Date;
  limiter: RateLimiter;
  push?: Push | undefined;
  /** Hybrid search (D47): without it the tools search on words only. */
  semantic?: Semantic | undefined;
  /** The app's domain events (the Keepers subscribe, D60). */
  events?: DomainEvents | undefined;
}

/** The use cases, built once per server. */
export function mcpCore(options: CoreOptions) {
  const { db, push, semantic, events } = options;
  return {
    ...options,
    tasks: reportTasks(db, events),
    // MCP captures wake the Secretary too (D60, D65).
    entries: entryUseCases({ db, semantic, events }),
    approvals: approvalUseCases({ db, push, events }),
  };
}

export type Core = ReturnType<typeof mcpCore>;

/** A `Run` bound to `actor`: an MCP call carries no device or run token. */
export function runAs(core: Core, actor: Actor, oauthClientId?: string): Run {
  const ctx: CallContext = { actor, oauthClientId };
  return async (useCase, options) => {
    try {
      if (options?.write) {
        // The same bucket a REST write takes from (boardWriteLimit), with no device.
        const taken = core.limiter.take(`${actorKey(actor)}|device:none`);
        if (!taken.ok) {
          throw new HttpError(429, "rate_limited", "Too many writes; wait.");
        }
      }
      return { status: 200, body: await useCase(ctx) };
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/** A `Run` that answers every call with one error, without running anything. */
export function refusing(status: number, code: string, message: string): Run {
  return () => Promise.resolve({ status, body: { error: { code, message } } });
}

/** Arguments as a REST query string would carry them, so the query schemas read them alike. */
export function asQuery(
  args: Record<string, string | number | boolean | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(args)) {
    if (value !== undefined) out[key] = String(value);
  }
  return out;
}
