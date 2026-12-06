import { membershipFor } from "@sky-brain/kernel/scope/selected-workspace";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { personOf } from "@sky-brain/kernel/actor/keys";
import type { Db } from "@sky-brain/db/client";
import { approvalRequests as requests, members } from "@sky-brain/db/schema";
import { and, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { approvalVisibility, requesterDetails } from "./approval-visibility.ts";
import { memberRole } from "@sky-brain/kernel/scope/member-role";

interface ApprovalNotice {
  request_id: string;
  status: "approved" | "rejected";
}

function unacknowledged(ctx: CallContext): SQL | undefined {
  const { actor } = ctx;
  const requester = requesterDetails(ctx);
  if (!requester || actor.kind !== "agent") return undefined;
  return and(
    eq(requests.onBehalfOf, personOf(actor)),
    eq(requests.requesterClientId, requester.requester_client_id),
    requester.requester_profile_id
      ? eq(requests.requesterProfileId, requester.requester_profile_id)
      : isNull(requests.requesterProfileId),
    actor.hat
      ? eq(requests.requesterHatId, actor.hat.id)
      : isNull(requests.requesterHatId),
    isNotNull(requests.requesterClientId),
    isNotNull(requests.decidedAt),
    isNull(requests.noticeAcknowledgedAt),
  );
}

/** Items can lose visibility after the decision. Scan in decision order until the batch is full. */
export async function approvalNotices(
  db: Db,
  ctx: CallContext,
): Promise<ApprovalNotice[]> {
  const scope = unacknowledged(ctx);
  if (!scope) return [];
  const notices: ApprovalNotice[] = [];
  const pageSize = 25;
  let after: SQL | undefined;
  while (true) {
    const rows = await db
      .select({ request: requests })
      .from(requests)
      .innerJoin(
        members,
        and(
          eq(members.workspaceId, requests.workspaceId),
          membershipFor(personOf(ctx.actor)),
        ),
      )
      .where(and(scope, after))
      .orderBy(requests.decidedAt, requests.id)
      .limit(pageSize);
    for (const { request } of rows) {
      if (
        (request.status === "approved" || request.status === "rejected") &&
        (await approvalVisibility(db, ctx, request))
      ) {
        notices.push({ request_id: request.id, status: request.status });
        if (notices.length === 5) return notices;
      }
    }
    if (rows.length < pageSize) return notices;
    const { request } = rows[rows.length - 1]!;
    after = sql`(${requests.decidedAt}, ${requests.id}) > (${request.decidedAt}, ${request.id})`;
  }
}

/** The receipt is conditional so simultaneous acknowledgements and retries have the same effect. */
export async function acknowledgeApprovalNotice(
  db: Db,
  ctx: CallContext,
  id: string,
  now: Date,
): Promise<{ ok: true }> {
  const scope = unacknowledged(ctx);
  if (scope) {
    const where = and(scope, eq(requests.id, id));
    await db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(requests)
        .where(where)
        .for("update");
      if (
        request &&
        (request.status === "approved" || request.status === "rejected") &&
        (await memberRole(tx, request.workspaceId, ctx.actor)) &&
        (await approvalVisibility(tx, ctx, request))
      ) {
        await tx
          .update(requests)
          .set({ noticeAcknowledgedAt: now })
          .where(where);
      }
    });
  }
  return { ok: true };
}
