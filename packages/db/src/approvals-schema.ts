// Approval requests (docs/vision/HATS-AND-APPROVAL.md Part 2, D31), re-exported from schema.ts.
// An agent asks; only a person decides, on the web, in their own session.
import type {
  ApprovalItemKind,
  ApprovalStatus,
} from "@sky-brain/shared/approvals";
import type { KeeperMode, Schedule } from "@sky-brain/shared/keeper-schedule";
import type { MemoryType } from "@sky-brain/shared/memory";
import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { at, createdAt, createdBy, id } from "./columns.ts";
import { workspaces } from "./schema.ts";

/** An item and the state it was in when the request was made (`pin`). */
export interface PinnedItem {
  kind: ApprovalItemKind;
  id: string;
  pin: string;
  revises?: { id: string; version: number };
  contradicts?: { id: string; version: number };
  /** Entries: the memory the asker suggested keeping it in. */
  saveTo?: string;
  /** Entries: the memory type the asker suggested (D57). */
  memoryType?: MemoryType;
  /** The entry was approved already: the item only asks to re-type it. */
  retype?: boolean;
  /** The entry was approved already: the item only asks to keep it in `saveTo` (D70). */
  file?: boolean;
  /** A done goal: the item asks to archive it (D73). */
  archive?: boolean;
  /** A Keeper change (D81): the Keeper's settings when it was asked, shown as "now". */
  keeperWas?: { mode: KeeperMode; schedule: Schedule; paused: boolean };
  /** Set when decided: what the person did with this item. */
  outcome?: "approved" | "rejected" | "skipped";
  /** When kept in another memory: the person's new entry there. */
  savedAs?: string;
}

export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: id(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ...createdBy(),
    reason: text("reason").notNull(),
    items: jsonb("items").$type<PinnedItem[]>().notNull(),
    status: text("status").$type<ApprovalStatus>().notNull().default("pending"),
    decidedBy: text("decided_by"),
    decidedAt: at("decided_at"),
    requesterClientId: text("requester_client_id"),
    requesterProfileId: uuid("requester_profile_id"),
    requesterHatId: uuid("requester_hat_id"),
    noticeAcknowledgedAt: at("notice_acknowledged_at"),
    createdAt: createdAt(),
    expiresAt: at("expires_at").notNull(),
  },
  (t) => [
    index("approval_requests_workspace_status_idx").on(t.workspaceId, t.status),
    index("approval_requests_notice_idx")
      .on(
        t.onBehalfOf,
        t.requesterClientId,
        t.requesterProfileId,
        t.requesterHatId,
        t.decidedAt,
        t.id,
      )
      .where(
        sql`${t.requesterClientId} is not null and ${t.decidedAt} is not null and ${t.noticeAcknowledgedAt} is null`,
      ),
    check(
      "approval_requests_status",
      sql`${t.status} in ('pending', 'approved', 'rejected', 'expired', 'superseded')`,
    ),
    check(
      "approval_requests_author_kind",
      sql`${t.authorKind} in ('human', 'agent')`,
    ),
    // A decided request names who decided and when; a pending one names nobody.
    check(
      "approval_requests_decided",
      sql`(${t.status} in ('approved', 'rejected')) = (${t.decidedBy} is not null and ${t.decidedAt} is not null)`,
    ),
  ],
);
