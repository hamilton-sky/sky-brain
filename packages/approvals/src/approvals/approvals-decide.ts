// A person decides an approval request (D31, D39), in one transaction with the request locked.
// They may decide each item: approve (optionally keeping an entry in another memory), reject, or
// skip (it stays as it was). Every item they decide is checked against the state they were shown
// first: if one changed, the request becomes `superseded` and nothing is applied. Each change
// goes through the same code the web's own buttons use, so every rule there holds here too.
import type { Actor } from "@sky-brain/shared/actor";
import {
  MEMORY_CAPS,
  type CaptureRequest,
  type MemoryType,
} from "@sky-brain/shared/memory";
import type {
  ApprovalDecideRequest,
  ItemAction,
} from "@sky-brain/shared/approvals";
import type { Role } from "@sky-brain/shared/enums";
import { and, asc, eq, inArray } from "drizzle-orm";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import {
  approvalRequests,
  entries,
  type PinnedItem,
} from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  captureInTx,
  findEntry,
  setTrustInTx,
} from "@sky-brain/memory/entries-service";
import { reviseInTx } from "@sky-brain/memory/revise";
import { recordApprovedRelation } from "@sky-brain/memory/relations/relations";
import {
  approveGoal,
  cancelGoal,
  findGoal,
} from "@sky-brain/board/tasks/goals-service";
import { setArchived } from "@sky-brain/board/tasks/goal-archive";
import { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  assertTarget,
  findApproval,
  type ApprovalRow,
} from "./approvals-service.ts";

import { pinOf } from "./approval-pins.ts";
import { applyKeeperItem, lockKeeperItems } from "./keeper-change-items.ts";
import { reviewPinsCurrent } from "./review-evidence.ts";

type Outcome = { row: ApprovalRow } | { refused: HttpError };
type Human = Actor & { kind: "human" };
interface Plan {
  item: PinnedItem;
  action: ItemAction;
  saveTo?: string;
  /** The type to apply (D57): the person's pick, else the suggestion; null clears it. */
  memoryType?: MemoryType | null;
}

/** Lock the entries and their evidence in one order before checking any pins. */
async function lockReviewEntries(
  tx: DbOrTx,
  workspaceId: string,
  plan: Plan[],
): Promise<void> {
  const ids = plan.flatMap(({ item, action }) =>
    action === "skip" || item.kind !== "entry"
      ? []
      : [
          item.id,
          ...(item.revises ? [item.revises.id] : []),
          ...(item.contradicts ? [item.contradicts.id] : []),
        ],
  );
  if (ids.length === 0) return;
  await tx
    .select({ id: entries.id })
    .from(entries)
    .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, ids)))
    .orderBy(asc(entries.id))
    .for("no key update");
}

/** What to do with each item: the body's choice, or approve all (with the suggested memory). */
function planOf(row: ApprovalRow, body: ApprovalDecideRequest): Plan[] {
  if (!body.items) {
    return row.items.map((item) => ({
      item,
      action: "approve",
      saveTo: item.saveTo,
      memoryType: item.memoryType,
    }));
  }
  const chosen = new Map(body.items.map((i) => [i.id, i]));
  const unknown = body.items.find(
    (i) => !row.items.some((it) => it.id === i.id),
  );
  if (unknown) {
    throw new HttpError(
      400,
      "invalid_request",
      "No such item in this request.",
      {
        field: `item:${unknown.id}`,
      },
    );
  }
  const plan = row.items.map((item): Plan => {
    const c = chosen.get(item.id);
    return {
      item,
      action: c?.action ?? "skip",
      // A filing item (D70) asks only where to keep it: the asker's memory unless the person picks.
      saveTo: c?.save_to ?? (item.file ? item.saveTo : undefined),
      memoryType:
        c?.memory_type === undefined ? item.memoryType : c.memory_type,
    };
  });
  if (plan.every((p) => p.action === "skip")) {
    throw new HttpError(
      400,
      "invalid_request",
      "Pick at least one item to approve or reject.",
      { field: "items" },
    );
  }
  for (const p of plan) {
    if (p.saveTo !== undefined && p.item.kind !== "entry") {
      throw new HttpError(
        400,
        "invalid_request",
        "Only an entry is kept in a memory.",
        {
          field: `item:${p.item.id}`,
        },
      );
    }
  }
  return plan;
}

/**
 * Keeps an approved entry in another memory: the person's own copy there, approved (unless its
 * text is held), pointing back to the original with an `entry:<id>` ref. Only the owner keeps
 * something in About me (captureInTx refuses anyone else).
 */
async function keepIn(
  tx: DbOrTx,
  actor: Human,
  entryId: string,
  memoryId: string,
  now: Date,
): Promise<string | undefined> {
  const { entry } = await findEntry(tx, actor, entryId);
  if (memoryId === entry.memoryId) return undefined;
  await assertTarget(tx, actor, entry.workspaceId, memoryId);
  const refs = [...entry.refs, `entry:${entry.id}`].slice(-MEMORY_CAPS.refs);
  const copy: CaptureRequest = {
    memory_id: memoryId,
    kind: entry.kind,
    ...(entry.topic ? { topic: entry.topic } : {}),
    ...(entry.memoryType ? { memory_type: entry.memoryType } : {}),
    ...(entry.forAgent ? { for_agent: entry.forAgent } : {}),
    title: entry.title,
    body: entry.body,
    summary: entry.summary,
    questions: entry.questions,
    refs,
    ...(entry.source === "web" || entry.source === "import"
      ? { source: entry.source }
      : {}),
  };
  const row = await captureInTx(tx, actor, copy, now);
  return row.id;
}

/** The person's type for an entry they approve, as their own new version when it changes. */
async function retype(
  tx: DbOrTx,
  actor: Human,
  entryId: string,
  p: Plan,
  now: Date,
): Promise<void> {
  if (p.memoryType === undefined) return;
  const { entry } = await findEntry(tx, actor, entryId);
  if (entry.memoryType === p.memoryType) return;
  await reviseInTx(
    tx,
    actor,
    entryId,
    {
      memory_type: p.memoryType,
      // A skill tag needs a procedural entry; re-typing away from it drops the tag.
      ...(p.memoryType !== "procedural" && entry.forAgent
        ? { for_agent: null }
        : {}),
    },
    now,
  );
}

async function apply(
  tx: DbOrTx,
  actor: Human,
  p: Plan,
  now: Date,
): Promise<PinnedItem> {
  const { item, action } = p;
  if (action === "skip") return { ...item, outcome: "skipped" };
  if (item.kind === "keeper_change") {
    return applyKeeperItem(tx, actor, item, action, now);
  }
  if (item.kind === "goal") {
    const { goal } = await findGoal(tx, actor, item.id, true);
    if (item.archive) {
      // D73: a yes archives the done goal; a no leaves it on the Board as it is.
      if (action === "approve") await setArchived(tx, actor, goal, true, now);
      return {
        ...item,
        outcome: action === "approve" ? "approved" : "rejected",
      };
    }
    if (action === "approve") await approveGoal(tx, actor, goal, now);
    else await cancelGoal(tx, actor, goal, now);
    return { ...item, outcome: action === "approve" ? "approved" : "rejected" };
  }
  if (item.retype) {
    // Only the type was asked about: a no leaves the approved entry as it is.
    if (action === "approve") await retype(tx, actor, item.id, p, now);
    return { ...item, outcome: action === "approve" ? "approved" : "rejected" };
  }
  if (item.file) {
    // Already approved: a yes keeps the person's own copy in the chosen memory (D70); a no
    // leaves the entry where it is, still approved.
    if (action === "reject") return { ...item, outcome: "rejected" };
    await retype(tx, actor, item.id, p, now);
    return kept(item, await keepIn(tx, actor, item.id, p.saveTo!, now));
  }
  if (action === "reject") {
    await setTrustInTx(tx, actor, item.id, "rejected");
    return { ...item, outcome: "rejected" };
  }
  await setTrustInTx(tx, actor, item.id, "approved");
  await retype(tx, actor, item.id, p, now);
  // D84: the decision this one revises or contradicts is now part of its history.
  await recordEvidence(tx, actor, item, now);
  const savedAs =
    p.saveTo === undefined
      ? undefined
      : await keepIn(tx, actor, item.id, p.saveTo, now);
  return kept(item, savedAs);
}

async function recordEvidence(
  tx: DbOrTx,
  actor: Human,
  item: PinnedItem,
  now: Date,
): Promise<void> {
  if (!item.revises && !item.contradicts) return;
  const { entry } = await findEntry(tx, actor, item.id);
  if (item.revises) {
    await recordApprovedRelation(
      tx,
      actor,
      entry.workspaceId,
      item.id,
      "replaces",
      item.revises.id,
      now,
    );
  }
  if (item.contradicts) {
    await recordApprovedRelation(
      tx,
      actor,
      entry.workspaceId,
      item.id,
      "contradicts",
      item.contradicts.id,
      now,
    );
  }
}

const kept = (item: PinnedItem, savedAs: string | undefined): PinnedItem => ({
  ...item,
  outcome: "approved",
  ...(savedAs ? { savedAs } : {}),
});

export async function decideApproval(
  db: Db,
  actor: Human,
  id: string,
  to: "approved" | "rejected",
  body: ApprovalDecideRequest,
  assertWriter: (role: Role) => void,
  now: Date,
  events = new DomainEvents(),
): Promise<ApprovalRow> {
  const outcome: Outcome = await db.transaction(async (tx) => {
    const { row, role } = await findApproval(tx, { actor }, id, true);
    assertWriter(role);
    if (row.status !== "pending") {
      throw new HttpError(
        409,
        "invalid_state",
        `This request is already ${row.status}.`,
      );
    }
    const close = async (
      status: "expired" | "superseded",
      refused: HttpError,
    ) => {
      await tx
        .update(approvalRequests)
        .set({ status })
        .where(eq(approvalRequests.id, row.id));
      await audit(tx, actor, row, `approval.${status}`);
      return { refused };
    };
    if (row.expiresAt <= now) {
      return close(
        "expired",
        new HttpError(410, "expired", "This request has expired."),
      );
    }
    let items = row.items;
    let status = to;
    if (to === "approved") {
      const plan = planOf(row, body);
      await lockReviewEntries(tx, row.workspaceId, plan);
      await lockKeeperItems(
        tx,
        row.workspaceId,
        plan.filter((p) => p.action !== "skip").map((p) => p.item),
      );
      for (const p of plan) {
        if (p.action === "skip") continue;
        if (
          (await pinOf(tx, p.item)) !== p.item.pin ||
          !(await reviewPinsCurrent(tx, actor, row.workspaceId, p.item))
        ) {
          return close(
            "superseded",
            new HttpError(
              409,
              "superseded",
              "Something changed since this was asked; nothing was applied.",
              { field: `item:${p.item.id}` },
            ),
          );
        }
      }
      items = [];
      for (const p of plan) items.push(await apply(tx, actor, p, now));
      if (!items.some((i) => i.outcome === "approved")) status = "rejected";
      // Items the person kept in Long-term memory may wake the Librarian (D60).
      const keptIn = plan
        .filter((p, i) => p.saveTo !== undefined && items[i]!.savedAs)
        .map((p) => p.saveTo!);
      if (keptIn.length > 0) {
        await events.emit(
          tx,
          {
            type: "entries_kept",
            actor,
            workspaceId: row.workspaceId,
            memoryIds: keptIn,
          },
          now,
        );
      }
    }
    const [done] = await tx
      .update(approvalRequests)
      .set({ status, items, decidedBy: actor.user_id, decidedAt: now })
      .where(eq(approvalRequests.id, row.id))
      .returning();
    await audit(
      tx,
      actor,
      done!,
      status === "approved" ? "approval.approve" : "approval.reject",
    );
    return { row: done! };
  });
  if ("refused" in outcome) throw outcome.refused;
  return outcome.row;
}

async function audit(
  tx: DbOrTx,
  actor: Actor,
  row: ApprovalRow,
  action: string,
) {
  const who = auditActor(actor);
  const count = (o: string) => row.items.filter((i) => i.outcome === o).length;
  await writeAudit(tx, {
    workspaceId: row.workspaceId,
    actor: who.actor,
    action,
    targetId: row.id,
    details: {
      ...who.details,
      items: row.items.length,
      approved: count("approved"),
      rejected: count("rejected"),
      kept_elsewhere: row.items.filter((i) => i.savedAs).length,
      channel: "web",
    },
  });
}
