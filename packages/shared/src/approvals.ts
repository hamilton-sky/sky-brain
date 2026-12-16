// Approval requests (docs/vision/HATS-AND-APPROVAL.md Part 2, D31). An agent asks the person to
// approve exact items; the person answers on a sky-brain page in their own session. A tool
// argument or chat text is never an approval (hard rule 3).
import { z } from "zod";
import { MEMORY_TYPES, type MemoryType } from "./memory.ts";
import { IdSchema } from "./scope.ts";

/** keeper_change: a proposed change to a Keeper's settings (D81). */
export const APPROVAL_ITEM_KINDS = ["goal", "entry", "keeper_change"] as const;
export type ApprovalItemKind = (typeof APPROVAL_ITEM_KINDS)[number];

export const APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "expired",
  "superseded",
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const APPROVAL_CAPS = {
  items: 20,
  reason: 300,
  /** Open (pending, not expired) requests one person may have from one actor. */
  openPerActor: 10,
  /** Minutes until a pending request expires. */
  ttlMinutes: 60,
  /** The longest look back `list_approvals` takes, in hours (a week). */
  listHours: 168,
} as const;

const approvalEvidenceFields = {
  revises: IdSchema.optional(),
  contradicts: IdSchema.optional(),
};

export const ApprovalItemSchema = z
  .strictObject({
    kind: z.enum(APPROVAL_ITEM_KINDS),
    id: IdSchema,
    /** Entries only: the memory the asker suggests keeping it in. The person may pick another. */
    save_to: IdSchema.optional(),
    ...approvalEvidenceFields,
    /**
     * Entries only (D57): the memory type the asker suggests. On an approved entry it asks to
     * re-type it; the person's yes is their own new version.
     */
    memory_type: z.enum(MEMORY_TYPES).optional(),
    /**
     * Goals only (D73): asks to archive a goal whose tasks are all done. The person's yes
     * archives it (it leaves the Board); a no leaves it where it is.
     */
    archive: z.literal(true).optional(),
  })
  .refine((i) => i.kind === "entry" || (!i.revises && !i.contradicts), {
    message: "Only entry proposals can identify an approved decision.",
  })
  .refine((i) => i.kind === "goal" || i.archive === undefined, {
    message: "Only a goal is archived.",
    path: ["archive"],
  })
  .refine((i) => i.kind === "entry" || i.save_to === undefined, {
    message: "Only an entry can be saved to a memory.",
    path: ["save_to"],
  })
  .refine((i) => i.kind === "entry" || i.memory_type === undefined, {
    message: "Only an entry has a memory type.",
    path: ["memory_type"],
  });
export type ApprovalItemRef = z.infer<typeof ApprovalItemSchema>;

export const ApprovalCreateRequestSchema = z.strictObject({
  items: z
    .array(ApprovalItemSchema)
    .min(1)
    .max(APPROVAL_CAPS.items)
    .refine(
      (items) =>
        new Set(items.map((i) => `${i.kind}:${i.id}`)).size === items.length,
      "Each item may appear once.",
    ),
  reason: z.string().trim().min(1).max(APPROVAL_CAPS.reason),
});
export type ApprovalCreateRequest = z.infer<typeof ApprovalCreateRequestSchema>;

/** What the person decided for one item. */
/** `GET /api/v1/approvals` (D74): `since_hours` lists every request of that window, any status. */
export const ApprovalListQuerySchema = z.object({
  since_hours: z.coerce
    .number()
    .int()
    .min(1)
    .max(APPROVAL_CAPS.listHours)
    .optional(),
});

export const ITEM_ACTIONS = ["approve", "reject", "skip"] as const;
export type ItemAction = (typeof ITEM_ACTIONS)[number];

/**
 * `POST /api/v1/approvals/:id/approve` with a body: a decision per item. An item left out is
 * skipped: it stays as it was. `save_to` (entries) keeps an approved entry in another memory:
 * the person's own copy there, pointing back to the original. No body: approve every item.
 */
export const ApprovalDecideRequestSchema = z.strictObject({
  items: z
    .array(
      z
        .strictObject({
          id: IdSchema,
          action: z.enum(ITEM_ACTIONS),
          save_to: IdSchema.optional(),
          /** The person's pick of memory type (null: not sorted); default the suggestion. */
          memory_type: z.enum(MEMORY_TYPES).nullable().optional(),
        })
        .refine((i) => i.action === "approve" || i.save_to === undefined, {
          message: "Only an approved item is saved to a memory.",
          path: ["save_to"],
        }),
    )
    .max(APPROVAL_CAPS.items)
    .refine(
      (items) => new Set(items.map((i) => i.id)).size === items.length,
      "Each item may appear once.",
    )
    .optional(),
});
export type ApprovalDecideRequest = z.infer<typeof ApprovalDecideRequestSchema>;

/** A memory an approved entry can be kept in. */
export interface ApprovalTarget {
  id: string;
  name: string;
  layer: "core" | "long" | "short";
}

export interface ApprovalRevision {
  previous: string;
  proposed: string;
  base_id?: string;
  base_version?: number;
}

export interface ApprovalConflict {
  id: string;
  title: string;
  body: string;
  version?: number;
}

/** One item as the person sees it: what it is now, pinned to the state that was shown. */
export interface ApprovalItem {
  kind: ApprovalItemKind;
  id: string;
  title: string;
  /** Goal: draft/approved/cancelled. Entry: its trust level. */
  state: string;
  /** True when the item changed since the request was made: approving would be refused. */
  changed: boolean;
  /** Review metadata is omitted from older responses and from requests the reader cannot compare. */
  version_pin?: string;
  operation?: "approve" | "revise" | "retype" | "file" | "archive";
  proposal?: { body: string; refs: string[] };
  revision?: ApprovalRevision;
  conflict?: ApprovalConflict;
  /** This item has distinguishing parameters outside the reviewer's visible scope. */
  review_incomplete?: boolean;
  /** Entries: the memory it is in now. */
  memory_id: string | null;
  /** Entries: where the asker suggests keeping it (default: where it is). */
  save_to: string | null;
  /** Entries: the memory type the asker suggests (D57), or null. */
  memory_type: MemoryType | null;
  /** True when the item only asks to re-type an approved entry. */
  retype: boolean;
  /** True when the item only asks to keep an approved entry in another memory (D70). */
  file: boolean;
  /** True when the item asks to archive a done goal (D73). */
  archive: boolean;
  /** After a decision: what happened to this item. */
  outcome: "approved" | "rejected" | "skipped" | null;
  /** When kept in another memory: the person's new entry there. */
  saved_as: string | null;
}

export interface ApprovalRequest {
  id: string;
  workspace_id: string;
  status: ApprovalStatus;
  reason: string;
  requested_by: string;
  items: ApprovalItem[];
  /** People only: the memories an approved entry can be kept in (empty for agents). */
  targets: ApprovalTarget[];
  /** The page the person opens to answer: `/a/<id>` on sky-brain's own origin. */
  path: string;
  created_at: string;
  expires_at: string;
  decided_by: string | null;
  decided_at: string | null;
}

/** A browser's push subscription, as `PushSubscription.toJSON()` gives it. */
export const PushSubscribeRequestSchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).max(1024),
  keys: z.strictObject({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(64),
  }),
  expirationTime: z.number().nullable().optional(),
});
export type PushSubscribeRequest = z.infer<typeof PushSubscribeRequestSchema>;

export const PushUnsubscribeRequestSchema = z.strictObject({
  endpoint: z.string().min(1).max(1024),
});

/** What a push carries: no item text, so a lock screen shows nothing private. */
export interface ApprovalPush {
  title: string;
  body: string;
  /** `/a/<id>` on sky-brain's own origin, or `/schedules` for a Keeper asking to run (D65). */
  path: string;
  /** Absent on a Keeper's ask, which is not an approval request. */
  approval_id?: string;
  items: number;
}
