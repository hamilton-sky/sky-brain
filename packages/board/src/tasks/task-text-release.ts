// The human-only release-text use case (`POST /api/v1/tasks/:id/release-text`): a person lets a
// held task's text through. 404 for an unknown or unseen task, 403 for a viewer, 409 when the
// task is not held. Only a person (kernel/policy).
import { eq } from "drizzle-orm";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db } from "@sky-brain/db/client";
import { tasks } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { personFor } from "@sky-brain/kernel/policy/policy";
import {
  assertRunScope,
  assertWriter,
} from "@sky-brain/kernel/run-tokens/run-scope";
import { dependsOn, findTask } from "./task-lookup.ts";
import { toWireTask } from "./wire.ts";

export async function releaseTaskText(
  db: Db,
  ctx: CallContext,
  id: string,
  t: Date,
) {
  personFor(ctx.actor, "release_text");
  const row = await db.transaction(async (tx) => {
    const { task, role } = await findTask(tx, ctx.actor, id, true);
    assertRunScope(ctx, task);
    assertWriter(ctx, role);
    if (task.quarantinedBecause === null) {
      throw new HttpError(409, "invalid_state", "The task is not held.");
    }
    const [updated] = await tx
      .update(tasks)
      .set({ quarantinedBecause: null, updatedAt: t })
      .where(eq(tasks.id, task.id))
      .returning();
    const who = auditActor(ctx.actor);
    await writeAudit(tx, {
      workspaceId: task.workspaceId,
      actor: who.actor,
      action: "task.release_text",
      targetId: task.id,
      details: {
        ...who.details,
        goal_id: task.goalId,
        quarantined_because: task.quarantinedBecause,
      },
    });
    return updated!;
  });
  return { task: toWireTask(row, await dependsOn(db, row.id), t) };
}
