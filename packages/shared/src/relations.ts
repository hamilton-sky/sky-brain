// Decision history (D84): how entries relate over time, and what the brain currently believes.
import { z } from "zod";
import { IdSchema } from "./scope.ts";

export const RELATION_KINDS = [
  "replaces",
  "contradicts",
  "depends_on",
  "confirmed_by",
  "valid_until",
] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];

export const RELATION_STATUSES = ["proposed", "approved", "rejected"] as const;
export type RelationStatus = (typeof RELATION_STATUSES)[number];

export const RelateRequestSchema = z
  .strictObject({
    entry_id: IdSchema,
    relation: z.enum(RELATION_KINDS),
    /** The other entry; leave out for valid_until. */
    target_id: IdSchema.optional(),
    /** For valid_until: when the entry stops holding (ISO). */
    until: z.iso.datetime({ offset: true }).optional(),
    reason: z.string().trim().max(300).optional(),
  })
  .refine(
    (r) =>
      r.relation === "valid_until"
        ? r.until !== undefined && r.target_id === undefined
        : r.target_id !== undefined && r.until === undefined,
    {
      message:
        "valid_until takes until and no target_id; every other relation takes target_id.",
    },
  )
  .refine((r) => r.target_id !== r.entry_id, {
    message: "An entry cannot relate to itself.",
    path: ["target_id"],
  });
export type RelateRequest = z.infer<typeof RelateRequestSchema>;

export const RelationDecideSchema = z.strictObject({
  decision: z.enum(["approve", "reject"]),
});

export interface EntryRelation {
  id: string;
  entry_id: string;
  relation: RelationKind;
  target_id: string | null;
  until: string | null;
  reason: string;
  status: RelationStatus;
  author_kind: "human" | "agent";
  author: string;
  created_at: string;
}

export const DecisionsQuerySchema = z.strictObject({
  workspace_id: IdSchema.optional(),
  /** Words to narrow the decisions; leave out for the newest. */
  q: z.string().trim().min(1).max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DecisionsQuery = z.infer<typeof DecisionsQuerySchema>;

/**
 * current: approved and nothing approved replaces it. replaced: an approved decision replaces it.
 * contradicted: an approved decision contradicts it and neither replaces the other yet.
 * expired: its valid_until has passed. proposed: not approved yet.
 */
export const DECISION_STATES = [
  "current",
  "replaced",
  "contradicted",
  "expired",
  "proposed",
] as const;
export type DecisionState = (typeof DECISION_STATES)[number];

export interface DecisionView {
  entry_id: string;
  title: string;
  summary: string;
  trust: string;
  updated_at: string;
  state: DecisionState;
  /** The entries behind the state: what replaced or contradicts it. */
  because: { entry_id: string; title: string; reason: string }[];
  depends_on: string[];
  confirmed_by: string[];
  valid_until: string | null;
  /** Relations an agent proposed that wait for the person. */
  proposed_relations: EntryRelation[];
}
