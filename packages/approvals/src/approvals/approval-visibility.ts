import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { personOf } from "@sky-brain/kernel/actor/keys";
import type { DbOrTx } from "@sky-brain/db/client";
import { auditLog } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { findEntry } from "@sky-brain/memory/entries-service";
import { findGoal } from "@sky-brain/board/tasks/goals-service";
import { findKeeperProposal } from "@sky-brain/board/keepers/keeper-proposals";
import { and, eq, sql } from "drizzle-orm";
import type { ApprovalRow } from "./approvals-service.ts";

export function requesterDetails({ actor, oauthClientId }: CallContext) {
  if (actor.kind !== "agent" || !oauthClientId) return undefined;
  return {
    requester_client_id: oauthClientId,
    requester_profile_id: actor.profile?.id ?? null,
  };
}

async function isApprovalRequester(
  db: DbOrTx,
  ctx: CallContext,
  request: ApprovalRow,
): Promise<boolean> {
  const details = requesterDetails(ctx);
  if (
    !details ||
    request.authorKind !== "agent" ||
    request.onBehalfOf !== personOf(ctx.actor) ||
    !request.items.some(
      (item) => item.kind === "entry" && item.outcome === "rejected",
    )
  ) {
    return false;
  }
  const [event] = await db
    .select({ seq: auditLog.seq })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.workspaceId, request.workspaceId),
        eq(auditLog.targetId, request.id),
        eq(auditLog.action, "approval.request"),
        sql`${auditLog.details} @> ${JSON.stringify(details)}::jsonb`,
      ),
    )
    .limit(1);
  return event !== undefined;
}

/** Apply current item access before giving a requester the recorded outcome of a rejected entry. */
export async function approvalVisibility(
  db: DbOrTx,
  ctx: CallContext,
  row: ApprovalRow,
) {
  const { actor } = ctx;
  const requester = await isApprovalRequester(db, ctx, row);
  for (const item of row.items) {
    try {
      const current =
        item.kind === "goal"
          ? (await findGoal(db, actor, item.id)).goal
          : item.kind === "keeper_change"
            ? (await findKeeperProposal(db, actor, item.id)).proposal
            : (
                await findEntry(db, actor, item.id, {
                  rejectedOutcome: requester && item.outcome === "rejected",
                })
              ).entry;
      if (current.workspaceId !== row.workspaceId) return null;
    } catch (err) {
      if (!(err instanceof HttpError) || err.status !== 404) throw err;
      return null;
    }
  }
  return { row, requester };
}
