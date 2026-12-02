// The ready list behind `GET /api/v1/tasks/ready` and the `next_task` tool (cloud-task-board
// spec.md Routes): the tasks the caller may claim now, goal oldest first, then position. Check
// order: the project (required unless a run token names one); the project and membership, and a
// run token's project (404).
import type { ReadyQuery } from "@sky-brain/shared/tasks";
import { and, asc, eq } from "drizzle-orm";
import { personOf } from "@sky-brain/kernel/actor/keys";
import {
  runScopeOf,
  type CallContext,
} from "@sky-brain/kernel/actor/call-context";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, tasks } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { assertRunScope } from "@sky-brain/kernel/run-tokens/run-scope";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { insideWall } from "@sky-brain/kernel/scope/identity-wall";
import { eligibleTask } from "./eligibility.ts";
import { dependsOnMany } from "./task-lookup.ts";
import { toWireTask } from "./wire.ts";

export async function listReady(
  db: DbOrTx,
  ctx: CallContext,
  query: ReadyQuery,
  t: Date,
) {
  const run = ctx.run;
  const projectId =
    query.project_id ?? (run?.kind === "run" ? run.projectId : undefined);
  if (projectId === undefined) {
    throw new HttpError(400, "invalid_request", "project_id is required.", {
      field: "project_id",
    });
  }
  const scope = await resolveScope(db, ctx.actor, { project_id: projectId });
  assertRunScope(ctx, { workspaceId: scope.workspaceId, projectId });
  const rows = await db
    .select({ task: tasks })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(
      and(
        eq(tasks.projectId, projectId),
        insideWall(ctx.actor, goals.hatId),
        query.goal_id === undefined
          ? undefined
          : eq(tasks.goalId, query.goal_id),
        eligibleTask({
          person: personOf(ctx.actor),
          now: t,
          runScope: runScopeOf(ctx),
        }),
      ),
    )
    .orderBy(asc(goals.createdAt), asc(goals.id), asc(tasks.position))
    .limit(query.limit);
  const deps = await dependsOnMany(
    db,
    rows.map((r) => r.task.id),
  );
  return {
    tasks: rows.map((r) => toWireTask(r.task, deps.get(r.task.id)!, t)),
  };
}
