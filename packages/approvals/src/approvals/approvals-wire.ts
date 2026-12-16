// An approval request as a reader sees it: each item as it is now, whether it changed since it
// was asked, what was decided for it, and (for people) the memories an entry can be kept in.
import { can, canWrite } from "@sky-brain/kernel/policy/policy";
import type { Actor } from "@sky-brain/shared/actor";
import type {
  ApprovalItem,
  ApprovalRequest,
  ApprovalTarget,
} from "@sky-brain/shared/approvals";
import type { DbOrTx } from "@sky-brain/db/client";
import { findEntry } from "@sky-brain/memory/entries-service";
import { findGoal } from "@sky-brain/board/tasks/goals-service";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  findMemory,
  listMemories,
  workspaceIdentityIds,
} from "@sky-brain/memory/memories";
import { memberRole } from "@sky-brain/kernel/scope/member-role";
import { notFound, type ApprovalRow } from "./approvals-service.ts";
import { pinOf } from "./approval-pins.ts";
import { keeperItemNow } from "./keeper-change-items.ts";
import { reviewEvidence } from "./review-evidence.ts";

/** The status a reader sees: a pending request past its time is expired. */
const statusAt = (row: ApprovalRow, now: Date) =>
  row.status === "pending" && row.expiresAt <= now ? "expired" : row.status;

/** Where a person may keep an approved entry: memories they may write, About me for the owner. */
async function targetsFor(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
): Promise<ApprovalTarget[]> {
  if (!can(actor, "approve")) return [];
  if (!canWrite(await memberRole(db, workspaceId, actor))) return [];
  const rows = await listMemories(db, actor, workspaceId);
  const allowed = await workspaceIdentityIds(db, actor, workspaceId);
  const order = { core: 0, long: 1, short: 2 } as const;
  return rows
    .filter(
      (m) =>
        m.layer !== "working" &&
        (allowed === null || (m.hatId !== null && allowed.includes(m.hatId))),
    )
    .map((m) => ({
      id: m.id,
      name: m.name,
      layer: m.layer as ApprovalTarget["layer"],
    }))
    .sort((a, b) => order[a.layer] - order[b.layer]);
}

async function visibleRef(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  id: string | undefined,
  kind: "entry" | "memory",
): Promise<string | null> {
  if (!id) return null;
  try {
    const row =
      kind === "entry"
        ? (await findEntry(db, actor, id)).entry
        : (await findMemory(db, actor, id)).memory;
    return row.workspaceId === workspaceId ? id : null;
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) return null;
    throw err;
  }
}

async function currentRow(
  db: DbOrTx,
  actor: Actor,
  row: ApprovalRow,
  item: ApprovalRow["items"][number],
  requester: boolean,
) {
  try {
    if (item.kind === "keeper_change") {
      return await keeperItemNow(db, actor, row.workspaceId, item.id);
    }
    if (item.kind === "goal") {
      const { goal } = await findGoal(db, actor, item.id);
      if (goal.workspaceId !== row.workspaceId) throw notFound();
      return {
        title: goal.title,
        state: goal.status,
        archived: goal.archivedAt !== null,
        memoryId: null,
        entry: undefined,
      };
    }
    const { entry } = await findEntry(db, actor, item.id, {
      rejectedOutcome: requester && item.outcome === "rejected",
    });
    if (entry.workspaceId !== row.workspaceId) throw notFound();
    const hidden = actor.kind === "agent" && entry.trust === "rejected";
    return {
      title: hidden ? null : entry.title,
      state: entry.trust,
      archived: false,
      memoryId: hidden ? null : entry.memoryId,
      entry,
    };
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) throw notFound();
    throw err;
  }
}

/**
 * An item someone already decided elsewhere (the board's own Approve, say) after it was asked:
 * it reads as decided, not as a change that blocks the request. Its pin changed only because of
 * that decision, so nothing is applied twice and nothing is lost.
 */
function decidedAs(state: string): "approved" | "rejected" | null {
  if (state === "approved") return "approved";
  if (state === "cancelled" || state === "rejected") return "rejected";
  return null;
}

/** A pending request whose every item is already decided reads as done. */
function settled(items: ApprovalItem[]): ApprovalRequest["status"] {
  if (!items.every((i) => i.outcome !== null)) return "pending";
  return items.some((i) => i.outcome === "approved") ? "approved" : "rejected";
}

export async function approvalWire(
  db: DbOrTx,
  actor: Actor,
  row: ApprovalRow,
  now: Date,
  requester = false,
): Promise<ApprovalRequest> {
  const items: ApprovalItem[] = [];
  const open = statusAt(row, now) === "pending";
  for (const item of row.items) {
    const current = await currentRow(db, actor, row, item, requester);
    const itemChanged = (await pinOf(db, item)) !== item.pin;
    // An archive item (D73) reads "archived" once the goal is, here or on the Board.
    const state = item.archive && current.archived ? "archived" : current.state;
    // Archived elsewhere reads as done; any other change blocks the ask.
    const elsewhere = item.archive
      ? state === "archived"
        ? "approved"
        : null
      : decidedAs(state);
    const hidden = current.title === null;
    const saveTo = hidden
      ? null
      : await visibleRef(db, actor, row.workspaceId, item.saveTo, "memory");
    const review = await reviewEvidence(db, actor, item, current.entry);
    items.push({
      ...review,
      // A Keeper change (D81) shows what would change, now and as proposed.
      ...("proposal" in current ? { proposal: current.proposal } : {}),
      ...(item.saveTo && !saveTo && actor.kind === "human"
        ? { review_incomplete: true }
        : {}),
      kind: item.kind,
      id: item.id,
      title: current.title ?? "(not available)",
      state,
      changed: itemChanged || review.review_incomplete === true,
      memory_id: current.memoryId,
      save_to: saveTo,
      memory_type: current.title === null ? null : (item.memoryType ?? null),
      retype: current.title !== null && (item.retype ?? false),
      file: current.title !== null && (item.file ?? false),
      archive: current.title !== null && (item.archive ?? false),
      outcome: item.outcome ?? (open && itemChanged ? elsewhere : null),
      saved_as:
        current.title === null
          ? null
          : await visibleRef(db, actor, row.workspaceId, item.savedAs, "entry"),
    });
  }
  const status = open ? settled(items) : statusAt(row, now);
  return {
    id: row.id,
    workspace_id: row.workspaceId,
    status,
    reason: row.reason,
    requested_by: row.author,
    items,
    targets:
      status === "pending" ? await targetsFor(db, actor, row.workspaceId) : [],
    path: `/a/${row.id}`,
    created_at: row.createdAt.toISOString(),
    expires_at: row.expiresAt.toISOString(),
    decided_by: row.decidedBy,
    decided_at: row.decidedAt?.toISOString() ?? null,
  };
}
