// How entries relate over time (D84): a decision replaces, contradicts, depends on or is confirmed
// by another entry, or holds only until a date. A person's relation holds at once; an agent's is
// proposed until the person approves it, like every other agent write (hard rule 3).
import type { RelationKind, RelationStatus } from "@sky-brain/shared/relations";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { at, createdAt, createdBy, id } from "./columns.ts";
import { entries } from "./memory-schema.ts";
import { workspaces } from "./schema.ts";

export const entryRelations = pgTable(
  "entry_relations",
  {
    id: id(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    /** The entry the relation is about: "this decision replaces ...". */
    fromEntryId: uuid("from_entry_id")
      .notNull()
      .references(() => entries.id, { onDelete: "cascade" }),
    relation: text("relation").$type<RelationKind>().notNull(),
    /** The other entry; null only for `valid_until`. */
    toEntryId: uuid("to_entry_id").references(() => entries.id, {
      onDelete: "cascade",
    }),
    /** For `valid_until`: when the entry stops holding. */
    until: at("until"),
    /** Why, in one line: shown when someone asks why we changed our minds. */
    reason: text("reason").notNull().default(""),
    status: text("status").$type<RelationStatus>().notNull(),
    ...createdBy(),
    decidedBy: text("decided_by"),
    decidedAt: at("decided_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("entry_relations_from_idx").on(t.fromEntryId),
    index("entry_relations_to_idx").on(t.toEntryId),
    uniqueIndex("entry_relations_one_live")
      .on(
        t.fromEntryId,
        t.relation,
        sql`coalesce(${t.toEntryId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      )
      .where(sql`${t.status} <> 'rejected'`),
    check(
      "entry_relations_kind",
      sql`${t.relation} in ('replaces', 'contradicts', 'depends_on', 'confirmed_by', 'valid_until')`,
    ),
    check(
      "entry_relations_status",
      sql`${t.status} in ('proposed', 'approved', 'rejected')`,
    ),
    check(
      "entry_relations_target",
      sql`(${t.relation} = 'valid_until') = (${t.toEntryId} is null and ${t.until} is not null)`,
    ),
    check("entry_relations_not_self", sql`${t.fromEntryId} <> ${t.toEntryId}`),
    check(
      "entry_relations_author_kind",
      sql`${t.authorKind} in ('human', 'agent')`,
    ),
  ],
);
