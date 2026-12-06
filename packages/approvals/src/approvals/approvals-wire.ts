// An approval request as a reader sees it: each item as it is now, whether it changed since it
// was asked, what was decided for it, and (for people) the memories an entry can be kept in.
import { can, canWrite } from "@sky-brain/kernel/policy/policy";
import type { Actor } from "@sky-brain/shared/actor";
import type {
  ApprovalItem,
  ApprovalRequest,
  ApprovalTarget,
} from "@sky-brain/shared/approvals";
import { and, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, goals } from "@sky-brain/db/schema";
import { listMemories, workspaceIdentityIds } from "@sky-brain/memory/memories";
import { memberRole } from "@sky-brain/kernel/scope/member-role";
import { pinOf, type ApprovalRow } from "./approvals-service.ts";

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
        (allowed === null ||
          (m.identity_id !== null && allowed.includes(m.identity_id))),
    )
    .map((m) => ({
      id: m.id,
      name: m.name,
      layer: m.layer as ApprovalTarget["layer"],
    }))
    .sort((a, b) => order[a.layer] - order[b.layer]);
}

async function currentRows(db: DbOrTx, row: ApprovalRow) {
  const goalIds = row.items.filter((i) => i.kind === "goal").map((i) => i.id);
  const entryIds = row.items.filter((i) => i.kind === "entry").map((i) => i.id);
  const goalRows = goalIds.length
    ? await db
        .select({
          id: goals.id,
          title: goals.title,
          state: goals.status,
          held: goals.quarantinedBecause,
          archivedAt: goals.archivedAt,
        })
        .from(goals)
        .where(
          and(
            inArray(goals.id, goalIds),
            eq(goals.workspaceId, row.workspaceId),
          ),
        )
    : [];
  const entryRows = entryIds.length
    ? await db
        .select({
          id: entries.id,
          title: entries.title,
          state: entries.trust,
          held: entries.quarantinedBecause,
          memoryId: entries.memoryId,
        })
        .from(entries)
        .where(
          and(
            inArray(entries.id, entryIds),
            eq(entries.workspaceId, row.workspaceId),
          ),
        )
    : [];
  return new Map<
    string,
    {
      title: string;
      state: string;
      held: string | null;
      memoryId?: string;
      archivedAt?: Date | null;
    }
  >([...goalRows, ...entryRows].map((r) => [r.id, r]));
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
): Promise<ApprovalRequest> {
  const byId = await currentRows(db, row);
  const items: ApprovalItem[] = [];
  const open = statusAt(row, now) === "pending";
  for (const item of row.items) {
    const current = byId.get(item.id);
    const changed = (await pinOf(db, item)) !== item.pin;
    // An archive item (D73) reads "archived" once the goal is, here or on the Board.
    const state = !current
      ? "gone"
      : item.archive && current.archivedAt
        ? "archived"
        : String(current.state);
    // Archived elsewhere reads as done; any other change blocks the ask.
    const elsewhere = item.archive
      ? state === "archived"
        ? "approved"
        : null
      : decidedAs(state);
    // Agents never see held text (hard rule 6), not even a title.
    const hidden =
      !current || (actor.kind === "agent" && current.held !== null);
    items.push({
      kind: item.kind,
      id: item.id,
      title: hidden ? "(not available)" : current.title,
      state,
      changed,
      memory_id: current?.memoryId ?? null,
      save_to: item.saveTo ?? null,
      memory_type: item.memoryType ?? null,
      retype: item.retype ?? false,
      file: item.file ?? false,
      archive: item.archive ?? false,
      outcome: item.outcome ?? (open && changed ? elsewhere : null),
      saved_as: item.savedAs ?? null,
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
