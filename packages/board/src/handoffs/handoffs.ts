// Handoffs (D83): where a session stopped, left on a project for the next session in any app.
// Writers of the brain may leave one (people and their agents, an everyday action, D45); reading
// follows the project's own rules (membership 404, identity wall D80). Every write is scanned for
// secrets (422) and instruction-like text is held: agents then see the note withheld (hard rule 6).
import type { Actor } from "@sky-brain/shared/actor";
import type { Handoff, HandoffRequest } from "@sky-brain/shared/handoffs";
import { and, desc, eq } from "drizzle-orm";
import { auditActor, authorOf, personOf } from "@sky-brain/kernel/actor/keys";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { goals, handoffs } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  heldBecause,
  refuseSecrets,
} from "@sky-brain/kernel/guards/write-guards";
import { assertRunScope } from "@sky-brain/kernel/run-tokens/run-scope";
import { findWritableProject } from "../projects/project-rows.ts";

type HandoffRow = typeof handoffs.$inferSelect;

const WITHHELD = "[withheld: held for the person's review]";

/** The wire shape; an agent never reads held text (hard rule 6). */
export function handoffWire(row: HandoffRow, actor: Actor): Handoff {
  const hide = row.quarantinedBecause !== null && actor.kind === "agent";
  const text = (s: string) => (hide ? WITHHELD : s);
  const list = (l: string[]) => (hide ? [] : l);
  return {
    id: row.id,
    project_id: row.projectId,
    goal_id: row.goalId,
    author_kind: row.authorKind as Handoff["author_kind"],
    author: row.author,
    summary: text(row.summary),
    done: list(row.done),
    in_progress: list(row.inProgress),
    blocked: list(row.blocked),
    decisions: list(row.decisions),
    next: text(row.next),
    refs: list(row.refs),
    branch: row.branch,
    quarantined_because: row.quarantinedBecause,
    created_at: row.createdAt.toISOString(),
  };
}

export async function leaveHandoff(
  db: Db,
  ctx: CallContext,
  body: HandoffRequest,
  now: Date,
): Promise<{ handoff: Handoff }> {
  const { actor } = ctx;
  const project = await findWritableProject(db, actor, body.project_id);
  assertRunScope(ctx, {
    workspaceId: project.workspaceId,
    projectId: project.id,
  });
  if (body.goal_id !== undefined) {
    const [goal] = await db
      .select({ id: goals.id })
      .from(goals)
      .where(and(eq(goals.id, body.goal_id), eq(goals.projectId, project.id)));
    if (!goal) {
      throw new HttpError(404, "not_found", "No such goal in this project.", {
        field: "goal_id",
      });
    }
  }
  const lists = {
    done: body.done ?? [],
    inProgress: body.in_progress ?? [],
    blocked: body.blocked ?? [],
    decisions: body.decisions ?? [],
  };
  const all = [
    ...lists.done,
    ...lists.inProgress,
    ...lists.blocked,
    ...lists.decisions,
  ];
  refuseSecrets([
    { name: "summary", value: body.summary },
    { name: "next", value: body.next },
    { name: "items", value: all.join("\n") },
    { name: "refs", value: (body.refs ?? []).join("\n") },
  ]);
  const held = heldBecause(body.summary, [body.next, ...all].join("\n"));
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(handoffs)
      .values({
        workspaceId: project.workspaceId,
        projectId: project.id,
        goalId: body.goal_id ?? null,
        hatId: project.hatId,
        authorKind: actor.kind,
        author: authorOf(actor),
        onBehalfOf: personOf(actor),
        summary: body.summary,
        ...lists,
        next: body.next,
        refs: body.refs ?? [],
        branch: body.branch ?? null,
        quarantinedBecause: held ?? null,
        createdAt: now,
      })
      .returning();
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId: project.workspaceId,
      actor: who.actor,
      action: "handoff.create",
      targetId: row!.id,
      details: {
        ...who.details,
        project_id: project.id,
        ...(held ? { quarantined_because: held } : {}),
      },
    });
    return { handoff: handoffWire(row!, actor) };
  });
}

/**
 * The newest handoffs of a project, newest first. The caller has already been shown the project
 * (membership and identity wall checked by its reader).
 */
export async function recentHandoffs(
  db: DbOrTx,
  actor: Actor,
  projectId: string,
  limit: number,
): Promise<Handoff[]> {
  const rows = await db
    .select()
    .from(handoffs)
    .where(eq(handoffs.projectId, projectId))
    .orderBy(desc(handoffs.createdAt))
    .limit(limit);
  return rows.map((r) => handoffWire(r, actor));
}
