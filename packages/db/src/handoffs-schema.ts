// Where a session stopped (D83): a note an agent (or a person) leaves on a project so the next
// session, in any app, can pick up the work. Append-only: a handoff is never edited, the next one
// supersedes it. It is working memory, not knowledge, so it needs no approval; what is worth keeping
// still goes through capture.
import { sql } from "drizzle-orm";
import { check, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, createdBy, id, textArray } from "./columns.ts";
import { projects, workspaces } from "./schema.ts";

export const handoffs = pgTable(
  "handoffs",
  {
    id: id(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** The goal the session worked on, if one; no foreign key, so a deleted goal keeps the note. */
    goalId: uuid("goal_id"),
    /** The identity the project belonged to when written (D80): the wall applies to the note too. */
    hatId: uuid("hat_id"),
    ...createdBy(),
    summary: text("summary").notNull(),
    done: textArray("done"),
    inProgress: textArray("in_progress"),
    blocked: textArray("blocked"),
    decisions: textArray("decisions"),
    next: text("next").notNull(),
    refs: textArray("refs"),
    branch: text("branch"),
    /** The quarantine pattern the text matched; agents then see the note withheld. */
    quarantinedBecause: text("quarantined_because"),
    createdAt: createdAt(),
  },
  (t) => [
    index("handoffs_project_idx").on(t.projectId, t.createdAt),
    check("handoffs_author_kind", sql`${t.authorKind} in ('human', 'agent')`),
  ],
);
