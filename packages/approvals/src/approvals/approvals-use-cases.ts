// Approval use cases behind `/api/v1/approvals` and the approval tools (D31): an agent (or a
// person) asks for approval of exact goals or entries; only a person, in their own session,
// approves or rejects (the router lets only people). Check order after the router's: run tokens
// refused (403); target and membership (404); role (403); state (409, 410).
import type {
  ApprovalCreateRequest,
  ApprovalDecideRequest,
} from "@sky-brain/shared/approvals";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { personFor } from "@sky-brain/kernel/policy/policy";
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import { assertWriter } from "@sky-brain/kernel/run-tokens/run-scope";
import type { Push } from "../push/push.ts";
import {
  createApproval,
  findApproval,
  listPending,
  listRecent,
} from "./approvals-service.ts";
import { decideApproval } from "./approvals-decide.ts";
import { approvalWire } from "./approvals-wire.ts";

/** Run and device tokens act for a task, not for the person's whole brain: 403. */
export function refuseRunTokens(ctx: CallContext): void {
  if (ctx.run) {
    throw new HttpError(
      403,
      "run_token_refused",
      "A run token cannot ask for or read approvals.",
    );
  }
}

export function approvalUseCases({
  db,
  push,
  events,
}: {
  db: Db;
  push?: Push | undefined;
  /** Kept entries are emitted here (the Keepers subscribe, D60). */
  events?: DomainEvents | undefined;
}) {
  return {
    async request(ctx: CallContext, body: ApprovalCreateRequest, t: Date) {
      refuseRunTokens(ctx);
      const { actor } = ctx;
      const row = await createApproval(
        db,
        ctx,
        body,
        (role) => assertWriter(ctx, role),
        t,
      );
      // Awaited, not fired and forgotten: a serverless function may stop once it has answered.
      if (push && actor.kind === "agent") {
        await push
          .notify(db, row.onBehalfOf, {
            title: "sky-brain",
            body: "An agent is waiting for your approval.",
            path: `/a/${row.id}`,
            approval_id: row.id,
            items: row.items.length,
          })
          .catch(() => {});
      }
      return { approval: await approvalWire(db, actor, row, t) };
    },

    /** Pending requests, or with `sinceHours` (D74) every request of the last N hours. */
    async list(ctx: CallContext, sinceHours: number | undefined, t: Date) {
      refuseRunTokens(ctx);
      const { actor } = ctx;
      const rows = sinceHours
        ? await listRecent(db, ctx, t, sinceHours)
        : await listPending(db, ctx, t);
      const approvals = await Promise.all(
        rows.map(({ row, requester }) =>
          approvalWire(db, actor, row, t, requester),
        ),
      );
      // A request whose items were all decided elsewhere has nothing left to ask.
      return {
        approvals: sinceHours
          ? approvals
          : approvals.filter((a) => a.status === "pending"),
      };
    },

    async get(ctx: CallContext, id: string, t: Date) {
      refuseRunTokens(ctx);
      const { row, requester } = await findApproval(db, ctx, id);
      return { approval: await approvalWire(db, ctx.actor, row, t, requester) };
    },

    /** Approve (item by item, D39) or reject: people only, owners and editors. */
    async decide(
      ctx: CallContext,
      id: string,
      to: "approved" | "rejected",
      body: ApprovalDecideRequest | Record<string, never>,
      t: Date,
    ) {
      const actor = personFor(
        ctx.actor,
        to === "approved" ? "approve" : "reject",
      );
      const row = await decideApproval(
        db,
        actor,
        id,
        to,
        body,
        (role) => assertWriter(ctx, role),
        t,
        events,
      );
      return { approval: await approvalWire(db, actor, row, t) };
    },
  };
}
