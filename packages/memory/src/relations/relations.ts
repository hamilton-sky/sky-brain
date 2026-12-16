// Relations between entries (D84): replaces, contradicts, depends on, confirmed by, valid until.
// Writers of the brain relate entries they can read. A person's relation holds at once; an agent's
// is proposed until a person approves it (hard rule 3). Approving a proposed decision that names the
// decision it revises or contradicts records the relation too, so history needs no second step.
import type { Actor } from "@sky-brain/shared/actor";
import type {
  EntryRelation,
  RelateRequest,
  RelationKind,
} from "@sky-brain/shared/relations";
import { and, eq, inArray, ne, or } from "drizzle-orm";
import { auditActor, authorOf, personOf } from "@sky-brain/kernel/actor/keys";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { entryRelations } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  heldBecause,
  refuseSecrets,
} from "@sky-brain/kernel/guards/write-guards";
import { assertCanWrite, personFor } from "@sky-brain/kernel/policy/policy";
import { findEntry } from "../entry-visibility.ts";

export type RelationRow = typeof entryRelations.$inferSelect;

export function relationWire(r: RelationRow): EntryRelation {
  return {
    id: r.id,
    entry_id: r.fromEntryId,
    relation: r.relation,
    target_id: r.toEntryId,
    until: r.until?.toISOString() ?? null,
    reason: r.reason,
    status: r.status,
    author_kind: r.authorKind === "human" ? "human" : "agent",
    author: r.author,
    created_at: r.createdAt.toISOString(),
  };
}

const conflict = () =>
  new HttpError(
    409,
    "relation_exists",
    "This relation is already recorded or waiting for the person.",
  );

/** A unique-index clash is the one conflict an insert here can hit. */
function isUniqueClash(err: unknown): boolean {
  const code =
    (err as { code?: string; cause?: { code?: string } }).code ??
    (err as { cause?: { code?: string } }).cause?.code;
  return code === "23505";
}

export async function relate(
  db: Db,
  ctx: CallContext,
  body: RelateRequest,
  now: Date,
): Promise<{ relation: EntryRelation }> {
  const { actor } = ctx;
  const from = await findEntry(db, actor, body.entry_id);
  assertCanWrite(from.role);
  if (body.target_id !== undefined) {
    const to = await findEntry(db, actor, body.target_id);
    if (to.entry.workspaceId !== from.entry.workspaceId) {
      throw new HttpError(404, "not_found", "No such entry.", {
        field: "target_id",
      });
    }
  }
  const reason = body.reason ?? "";
  refuseSecrets([{ name: "reason", value: reason }]);
  const held = heldBecause("", reason);
  const status = actor.kind === "human" ? "approved" : "proposed";
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(entryRelations)
        .values({
          workspaceId: from.entry.workspaceId,
          fromEntryId: from.entry.id,
          relation: body.relation,
          toEntryId: body.target_id ?? null,
          until: body.until ? new Date(body.until) : null,
          reason: held ? "[withheld: held for the person's review]" : reason,
          status,
          authorKind: actor.kind,
          author: authorOf(actor),
          onBehalfOf: personOf(actor),
          ...(status === "approved"
            ? { decidedBy: personOf(actor), decidedAt: now }
            : {}),
          createdAt: now,
        })
        .returning();
      const who = auditActor(actor);
      await writeAudit(tx, {
        workspaceId: from.entry.workspaceId,
        actor: who.actor,
        action: "relation.create",
        targetId: row!.id,
        details: { ...who.details, relation: body.relation, status },
      });
      return { relation: relationWire(row!) };
    });
  } catch (err) {
    if (isUniqueClash(err)) throw conflict();
    throw err;
  }
}

/** A person approves or rejects a relation an agent proposed. */
export async function decideRelation(
  db: Db,
  ctx: CallContext,
  id: string,
  decision: "approve" | "reject",
  now: Date,
): Promise<{ relation: EntryRelation }> {
  const person = personFor(ctx.actor, decision);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(entryRelations)
      .where(eq(entryRelations.id, id))
      .for("update");
    if (!row) throw new HttpError(404, "not_found", "No such relation.");
    const from = await findEntry(tx, person, row.fromEntryId);
    assertCanWrite(from.role);
    if (row.status !== "proposed") {
      throw new HttpError(409, "already_decided", "This relation is decided.");
    }
    const status = decision === "approve" ? "approved" : "rejected";
    const [updated] = await tx
      .update(entryRelations)
      .set({ status, decidedBy: person.user_id, decidedAt: now })
      .where(eq(entryRelations.id, id))
      .returning();
    await writeAudit(tx, {
      workspaceId: row.workspaceId,
      actor: auditActor(person).actor,
      action: `relation.${decision}`,
      targetId: id,
      details: {},
    });
    return { relation: relationWire(updated!) };
  });
}

/**
 * Inside an approval's transaction: the person approved a decision that names the one it revises
 * or contradicts, so the relation holds (D84). Already recorded: nothing changes.
 */
export async function recordApprovedRelation(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  fromId: string,
  relation: Extract<RelationKind, "replaces" | "contradicts">,
  toId: string,
  now: Date,
): Promise<void> {
  await tx
    .insert(entryRelations)
    .values({
      workspaceId,
      fromEntryId: fromId,
      relation,
      toEntryId: toId,
      reason: "",
      status: "approved",
      authorKind: actor.kind,
      author: authorOf(actor),
      onBehalfOf: personOf(actor),
      decidedBy: personOf(actor),
      decidedAt: now,
      createdAt: now,
    })
    .onConflictDoNothing();
}

/** Every live (not rejected) relation that touches these entries. */
export async function relationsOf(
  db: DbOrTx,
  workspaceId: string,
  entryIds: string[],
): Promise<RelationRow[]> {
  if (entryIds.length === 0) return [];
  return db
    .select()
    .from(entryRelations)
    .where(
      and(
        eq(entryRelations.workspaceId, workspaceId),
        ne(entryRelations.status, "rejected"),
        or(
          inArray(entryRelations.fromEntryId, entryIds),
          inArray(entryRelations.toEntryId, entryIds),
        ),
      ),
    );
}
