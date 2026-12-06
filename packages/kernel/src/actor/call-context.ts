// Who is calling and with which token, without the HTTP request around it. Use cases take a
// `CallContext`, so a REST route and an MCP tool hand them the same thing; `callContextOf(req)`
// (run-context.ts) builds one from a request.
import type { Actor } from "@sky-brain/shared/actor";
import type { Role } from "@sky-brain/shared/enums";
import type { Verb } from "@sky-brain/shared/run-tokens";

export interface RunContext {
  /** `device`: a device token (`sbd_`), which may only mint. `run`: a run token (`sbr_`). */
  kind: "device" | "run";
  deviceId: string;
  /** The run token's id; for a device token, the device's id. */
  tokenId: string;
  /** Set for a run token: what it is bound to. */
  workspaceId?: string;
  projectId?: string;
  role?: Role;
  verbs: readonly Verb[];
}

export interface CallContext {
  /** Verified from the token or session, never from a body (CLAUDE.md hard rule 2). */
  readonly actor: Actor;
  /** Exact OAuth registration of an authenticated MCP call. */
  readonly oauthClientId?: string | undefined;
  /** The device or run token the call came with; undefined without one. */
  readonly run?: RunContext | undefined;
}

/** The device behind the call, or null. */
export function deviceIdOf(ctx: CallContext): string | null {
  return ctx.run?.deviceId ?? null;
}

/** A run token's workspace and project; undefined for a caller without one. */
export function runScopeOf(
  ctx: CallContext,
): { workspaceId: string; projectId: string } | undefined {
  const run = ctx.run;
  if (run?.kind !== "run" || !run.workspaceId || !run.projectId) {
    return undefined;
  }
  return { workspaceId: run.workspaceId, projectId: run.projectId };
}
