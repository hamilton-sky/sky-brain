// Reading tasks for the use cases: one task with the caller's role, and the `depends_on` of a
// task or of many. Routers and use cases both read through here.
import type { Actor } from "@sky-brain/shared/actor";
import type { Role } from "@sky-brain/shared/enums";
import { eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, projects, taskDeps, tasks } from "@sky-brain/db/schema";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { behindWall } from "@sky-brain/kernel/scope/identity-wall";
import { liveTextHash } from "./eligibility.ts";
import { goalNotFound } from "./goals-service.ts";
import type { TaskRow } from "./wire.ts";

/**
 * The task and the caller's member role in its workspace. 404 when it does not exist, the person
 * is not a member, or the caller is an agent and the task or its goal is held or behind its identity
 * wall (D80). `forUpdate` locks
 * the task row until the transaction ends.
 */
export async function findTask(
  db: DbOrTx,
  actor: Actor,
  id: string,
  forUpdate = false,
): Promise<{ task: TaskRow; role: Role }> {
  const query = db
    .select({
      task: tasks,
      liveHash: liveTextHash,
      goalHeld: goals.quarantinedBecause,
      goalHat: goals.hatId,
      projectHat: projects.hatId,
    })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(eq(tasks.id, id));
  const [row] = await (forUpdate ? query.for("update", { of: tasks }) : query);
  if (
    !row ||
    (actor.kind === "agent" &&
      (row.task.quarantinedBecause !== null || row.goalHeld !== null)) ||
    behindWall(actor, row.goalHat) ||
    behindWall(actor, row.projectHat)
  ) {
    throw goalNotFound();
  }
  let role: Role;
  try {
    role = (await resolveScope(db, actor, { project_id: row.task.projectId }))
      .role;
  } catch {
    throw goalNotFound();
  }
  // The text as it is now, so `pinned` on the wire agrees with ready and claim.
  return { task: { ...row.task, textHash: row.liveHash }, role };
}

/** `depends_on` of each task, by task id. */
export async function dependsOnMany(
  db: DbOrTx,
  taskIds: string[],
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>(taskIds.map((id) => [id, []]));
  if (taskIds.length === 0) return map;
  const rows = await db
    .select()
    .from(taskDeps)
    .where(inArray(taskDeps.taskId, taskIds));
  for (const row of rows) map.get(row.taskId)?.push(row.dependsOnId);
  return map;
}

/** `depends_on` of one task. */
export async function dependsOn(db: DbOrTx, taskId: string): Promise<string[]> {
  return (await dependsOnMany(db, [taskId])).get(taskId)!;
}
