// Creating a memory (`POST /api/v1/memories`): in the person's own brain unless they name another
// workspace where they write. The policy check (person only) is the use case's.
import type { Actor } from "@sky-brain/shared/actor";
import type { MemoryCreateRequest } from "@sky-brain/shared/memory";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db } from "@sky-brain/db/client";
import { hats, memories } from "@sky-brain/db/schema";
import { and, eq } from "drizzle-orm";
import { assertCanWrite } from "@sky-brain/kernel/policy/policy";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  defaultWorkspace,
  workspaceIdentityIds,
  workspaceRoles,
  type MemoryRow,
} from "./memories.ts";

export async function createMemory(
  db: Db,
  actor: Actor,
  body: MemoryCreateRequest,
  t: Date,
): Promise<MemoryRow> {
  const workspaceId = body.workspace_id ?? (await defaultWorkspace(db, actor));
  const role = (await workspaceRoles(db, actor, workspaceId)).get(workspaceId);
  assertCanWrite(role);
  const allowed = await workspaceIdentityIds(db, actor, workspaceId);
  const identityId =
    body.identity_id ??
    (allowed !== null && allowed.length === 1 ? allowed[0] : null);
  if (allowed !== null && (!identityId || !allowed.includes(identityId))) {
    throw new HttpError(
      404,
      "no_such_identity",
      "Choose an identity you were invited to.",
      { field: "identity_id" },
    );
  }
  if (identityId) {
    const [identity] = await db
      .select({ id: hats.id })
      .from(hats)
      .where(and(eq(hats.id, identityId), eq(hats.workspaceId, workspaceId)));
    if (!identity) {
      throw new HttpError(404, "no_such_identity", "No such identity.", {
        field: "identity_id",
      });
    }
  }
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(memories)
      .values({
        workspaceId,
        layer: body.layer,
        name: body.name,
        hatId: identityId,
        createdAt: t,
      })
      .returning();
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId,
      actor: who.actor,
      action: "memory.create",
      targetId: created!.id,
      details: { layer: body.layer },
    });
    return created!;
  });
}
