// The device or run token a request came with, kept beside its actor (cloud-task-board spec.md
// Design). The `Actor` union does not change; routes read this with `runContextOf(req)`, or
// take both at once with `callContextOf(req)`.
import type { Request } from "express";
import type { CallContext, RunContext } from "./call-context.ts";
import { actorOf } from "./middleware.ts";

export type { RunContext } from "./call-context.ts";

const contexts = new WeakMap<Request, RunContext>();

export function setRunContext(req: Request, context: RunContext): void {
  contexts.set(req, context);
}

/** Undefined for a request that came without a device or run token. */
export function runContextOf(req: Request): RunContext | undefined {
  return contexts.get(req);
}

/** The actor and run token of a request, for a use case. */
export function callContextOf(req: Request): CallContext {
  return { actor: actorOf(req), run: contexts.get(req) };
}
