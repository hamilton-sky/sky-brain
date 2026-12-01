// What a run token is bound to, for the goal and task use cases to check: Check order step 7
// (a run token's project differs: 404) and step 8 (its role caps the member's role).
import { assertCanWrite } from "../policy/policy.ts";
import type { Role } from "@sky-brain/shared/enums";
import type { CallContext } from "../actor/call-context.ts";
import { HttpError } from "../http/http-error.ts";

/**
 * 404 `not_found` when the call carries a run token bound to another workspace or project,
 * or a device token (which is bound to none). A call without either passes.
 */
export function assertRunScope(
  ctx: CallContext,
  target: { workspaceId: string; projectId: string },
): void {
  const context = ctx.run;
  if (!context) return;
  if (
    context.kind !== "run" ||
    context.workspaceId !== target.workspaceId ||
    context.projectId !== target.projectId
  ) {
    throw new HttpError(404, "not_found", "No such goal or task.");
  }
}

const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

/** The lower of the run token's role and the member's role; the member's role without one. */
export function effectiveRole(ctx: CallContext, memberRole: Role): Role {
  const tokenRole = ctx.run?.role;
  if (tokenRole === undefined) return memberRole;
  return RANK[tokenRole] < RANK[memberRole] ? tokenRole : memberRole;
}

/** Check order step 8: owners and editors write; a run token's role caps the member's. */
export function assertWriter(ctx: CallContext, memberRole: Role): void {
  assertCanWrite(effectiveRole(ctx, memberRole));
}
