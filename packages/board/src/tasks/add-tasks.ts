// The add-tasks use case behind `POST /api/v1/goals/:id/tasks` and the `add_tasks` tool
// (cloud-task-board spec.md Routes). Check order: request shape and caps (the caller parses the
// body; a `depends_on` index must name an earlier task of the request); the goal and membership (404, the goal row locked);
// role (403); state (409 on a cancelled goal); a `depends_on` id must be a task of this goal
// (400); secrets in any task text (422); instruction-like text holds that task. Tasks, deps, a
// `created` event and a `task.create` audit row per task go in one transaction.
import type { Task, TaskInput, TasksAddRequest } from "@sky-brain/shared/tasks";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import {
  deviceIdOf,
  type CallContext,
} from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { taskDeps, tasks } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  assertRunScope,
  assertWriter,
} from "@sky-brain/kernel/run-tokens/run-scope";
import { findGoal } from "./goals-service.ts";
import { taskTextHash } from "./task-text.ts";
import { writeTaskEvent } from "./task-events.ts";
import { toWireTask, type GoalRow } from "./wire.ts";
import {
  heldBecause,
  refuseSecrets,
} from "@sky-brain/kernel/guards/write-guards";

const badDependency = (i: number) =>
  new HttpError(
    400,
    "invalid_request",
    "depends_on must name an earlier task of this request by index, or a task of this goal by id.",
    { field: `tasks.${i}.depends_on` },
  );

/** Check order step 6: every index names an earlier task of the same request. */
function assertEarlierIndexes(list: TaskInput[]): void {
  list.forEach((task, i) => {
    for (const dep of task.depends_on ?? []) {
      if (typeof dep === "number" && dep >= i) throw badDependency(i);
    }
  });
}

/** Every id must be a task of this goal the caller can see (an agent never sees a held one). */
async function assertGoalTaskIds(
  tx: DbOrTx,
  ctx: CallContext,
  goal: GoalRow,
  list: TaskInput[],
): Promise<void> {
  const ids = [
    ...new Set(
      list.flatMap((t) =>
        (t.depends_on ?? []).filter((d) => typeof d === "string"),
      ),
    ),
  ];
  if (ids.length === 0) return;
  const found = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        eq(tasks.goalId, goal.id),
        inArray(tasks.id, ids),
        ctx.actor.kind === "agent"
          ? isNull(tasks.quarantinedBecause)
          : undefined,
      ),
    );
  const known = new Set(found.map((r) => r.id));
  list.forEach((task, i) => {
    for (const dep of task.depends_on ?? []) {
      if (typeof dep === "string" && !known.has(dep)) throw badDependency(i);
    }
  });
}

/** Check order step 10: a secret in any task's title, body, lane, file or context ref. */
function refuseTaskSecrets(list: TaskInput[]): void {
  refuseSecrets(
    list.flatMap((t, i) => [
      { name: `tasks.${i}.title`, value: t.title },
      { name: `tasks.${i}.body`, value: t.body },
      ...(t.lane === undefined
        ? []
        : [{ name: `tasks.${i}.lane`, value: t.lane }]),
      ...(t.files ?? []).map((value, j) => ({
        name: `tasks.${i}.files.${j}`,
        value,
      })),
      ...(t.context_refs ?? []).map((value, j) => ({
        name: `tasks.${i}.context_refs.${j}`,
        value,
      })),
    ]),
  );
}

/** Inside the caller's transaction, with the goal row locked: inserts the checked tasks. */
async function insertTasks(
  tx: DbOrTx,
  ctx: CallContext,
  goal: GoalRow,
  list: TaskInput[],
  now: Date,
): Promise<Task[]> {
  const { actor } = ctx;
  const [last] = await tx
    .select({ max: sql<number>`coalesce(max(${tasks.position}), -1)::int` })
    .from(tasks)
    .where(eq(tasks.goalId, goal.id));
  const start = last!.max + 1;
  const rows = await tx
    .insert(tasks)
    .values(
      list.map((t, i) => {
        const files = t.files ?? null;
        const contextRefs = t.context_refs ?? [];
        return {
          goalId: goal.id,
          workspaceId: goal.workspaceId,
          projectId: goal.projectId,
          title: t.title,
          body: t.body,
          lane: t.lane ?? null,
          files,
          contextRefs,
          maxAttempts: t.max_attempts ?? 3,
          textHash: taskTextHash({
            title: t.title,
            body: t.body,
            files,
            context_refs: contextRefs,
          }),
          // A task added after approval is not pinned until the goal is approved again.
          approvedHash: null,
          quarantinedBecause: heldBecause(t.title, t.body) ?? null,
          position: start + i,
          authorKind: actor.kind,
          author: actor.kind === "human" ? actor.user_id : actor.agent_id,
          onBehalfOf: personOf(actor),
          createdAt: now,
          updatedAt: now,
        };
      }),
    )
    .returning();
  rows.sort((a, b) => a.position - b.position);
  const dependsOn = list.map((t) => [
    ...new Set(
      (t.depends_on ?? []).map((d) =>
        typeof d === "number" ? rows[d]!.id : d,
      ),
    ),
  ]);
  const depRows = rows.flatMap((row, i) =>
    dependsOn[i]!.map((dependsOnId) => ({ taskId: row.id, dependsOnId })),
  );
  if (depRows.length > 0) await tx.insert(taskDeps).values(depRows);
  const who = auditActor(actor);
  const deviceId = deviceIdOf(ctx);
  for (const row of rows) {
    await writeTaskEvent(tx, { task: row, kind: "created", ctx, at: now });
    await writeAudit(tx, {
      workspaceId: goal.workspaceId,
      actor: who.actor,
      action: "task.create",
      targetId: row.id,
      details: {
        ...who.details,
        goal_id: goal.id,
        ...(deviceId ? { device_id: deviceId } : {}),
        ...(row.quarantinedBecause
          ? { quarantined_because: row.quarantinedBecause }
          : {}),
      },
    });
  }
  return rows.map((row, i) => toWireTask(row, dependsOn[i]!, now));
}

/** Adds `body.tasks` to goal `goalId` in one transaction; returns them as on the wire. */
export async function addTasks(
  db: Db,
  ctx: CallContext,
  goalId: string,
  body: TasksAddRequest,
  t: Date,
): Promise<{ tasks: Task[] }> {
  assertEarlierIndexes(body.tasks);
  const made = await db.transaction(async (tx) => {
    const { goal, role } = await findGoal(tx, ctx.actor, goalId, true);
    assertRunScope(ctx, goal);
    assertWriter(ctx, role);
    if (goal.status === "cancelled") {
      throw new HttpError(
        409,
        "invalid_state",
        "Tasks cannot be added to a cancelled goal.",
      );
    }
    await assertGoalTaskIds(tx, ctx, goal, body.tasks);
    refuseTaskSecrets(body.tasks);
    return insertTasks(tx, ctx, goal, body.tasks, t);
  });
  return { tasks: made };
}
