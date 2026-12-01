// Creating a memory (`POST /api/v1/memories`): in the person's own brain unless they name another
// workspace where they write. The policy check (person only) is the use case's.
import type { Actor } from "@sky-brain/shared/actor";
import type { MemoryCreateRequest } from "@sky-brain/shared/memory";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db } from "@sky-brain/db/client";
import { memories } from "@sky-brain/db/schema";
import { assertCanWrite } from "@sky-brain/kernel/policy/policy";
import { ownWorkspace, workspaceRoles, type MemoryRow } from "./memories.ts";

export async function createMemory(
  db: Db,
  actor: Actor,
  body: MemoryCreateRequest,
  t: Date,
): Promise<MemoryRow> {
  const workspaceId = body.workspace_id ?? (await ownWorkspace(db, actor));
  const role = (await workspaceRoles(db, actor, workspaceId)).get(workspaceId);
  assertCanWrite(role);
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(memories)
      .values({
        workspaceId,
        layer: body.layer,
        name: body.name,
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
