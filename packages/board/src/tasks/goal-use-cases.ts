// Goal use cases behind `/api/v1/goals` and the goal tools: propose a draft, list, get, attach or
// detach a document, and a person's change to one goal (approve, cancel, release, archive,
// unarchive, send to long-term memory). Check order after the router's checks (humans only, rate
// limit, request shape): person-only actions (403, kernel/policy); target and membership (404);
// role (403); state (409); secrets (422); quarantine.
import type { GoalCreateRequest } from "@sky-brain/shared/tasks";
import { and, eq } from "drizzle-orm";
import {
  deviceIdOf,
  type CallContext,
} from "@sky-brain/kernel/actor/call-context";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { features } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { can, personFor } from "@sky-brain/kernel/policy/policy";
import {
  assertRunScope,
  assertWriter,
} from "@sky-brain/kernel/run-tokens/run-scope";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import {
  heldBecause,
  refuseSecrets,
} from "@sky-brain/kernel/guards/write-guards";
import type { QueueResult } from "../keepers/keeper-jobs.ts";
import { attachDocument, detachDocument, documentsOf } from "./goal-docs.ts";
import {
  assertAssignable,
  createGoal,
  findGoal,
  goalTasks,
  goalWire,
  listGoals,
} from "./goals-service.ts";
import type { GoalRow } from "./wire.ts";

/** Creates a draft goal; only a person can approve it. */
export async function proposeGoal(
  db: Db,
  ctx: CallContext,
  body: GoalCreateRequest,
  t: Date,
) {
  const { actor } = ctx;
  const projectId = body.project_id;
  const scope = await resolveScope(db, actor, { project_id: projectId });
  if (body.feature_id !== undefined) {
    const [feature] = await db
      .select({ id: features.id })
      .from(features)
      .where(
        and(
          eq(features.id, body.feature_id),
          eq(features.projectId, projectId),
        ),
      );
    if (!feature) throw new HttpError(404, "not_found", "No such scope.");
  }
  assertRunScope(ctx, { workspaceId: scope.workspaceId, projectId });
  assertWriter(ctx, scope.role);
  if (body.assignee !== undefined) {
    if (!can(actor, "assign")) {
      throw new HttpError(
        403,
        "agent_cannot_assign",
        "An agent cannot assign a goal.",
      );
    }
    await assertAssignable(db, scope.workspaceId, body.assignee);
  }
  refuseSecrets([
    { name: "title", value: body.title },
    { name: "body", value: body.body },
  ]);
  const row = await createGoal(
    db,
    actor,
    {
      workspaceId: scope.workspaceId,
      projectId,
      featureId: body.feature_id ?? null,
      body,
      quarantinedBecause: heldBecause(body.title, body.body) ?? null,
      deviceId: deviceIdOf(ctx),
    },
    t,
  );
  return { goal: await goalWire(db, actor, row, t) };
}

/** A project's goals, with each goal's attached documents (summaries only) by goal id. */
export async function listProjectGoals(
  db: DbOrTx,
  ctx: CallContext,
  projectId: string,
  t: Date,
) {
  const { actor } = ctx;
  const scope = await resolveScope(db, actor, { project_id: projectId });
  assertRunScope(ctx, { workspaceId: scope.workspaceId, projectId });
  const list = await listGoals(db, actor, projectId, t);
  const docs = await documentsOf(
    db,
    actor,
    list.map((g) => g.id),
  );
  return { goals: list, documents: Object.fromEntries(docs) };
}

/** One goal with its tasks and documents. */
export async function getGoal(
  db: DbOrTx,
  ctx: CallContext,
  id: string,
  t: Date,
) {
  const { actor } = ctx;
  const { goal } = await findGoal(db, actor, id);
  assertRunScope(ctx, goal);
  return {
    goal: await goalWire(db, actor, goal, t),
    tasks: await goalTasks(db, actor, goal.id, t),
    documents: (await documentsOf(db, actor, [goal.id])).get(goal.id) ?? [],
  };
}

/** A writer's change to one goal, inside a transaction with the goal row locked. */
async function writeGoal<R>(
  db: Db,
  ctx: CallContext,
  id: string,
  change: (tx: DbOrTx, goal: GoalRow) => Promise<R>,
): Promise<R> {
  return db.transaction(async (tx) => {
    const { goal, role } = await findGoal(tx, ctx.actor, id, true);
    assertRunScope(ctx, goal);
    assertWriter(ctx, role);
    return change(tx, goal);
  });
}

/** Attach an entry the caller may read to a goal; people and agents who may write. */
export async function attachGoalDocument(
  db: Db,
  ctx: CallContext,
  id: string,
  entryId: string,
  t: Date,
) {
  await writeGoal(db, ctx, id, (tx, goal) =>
    attachDocument(tx, ctx.actor, goal, entryId, t),
  );
  return {
    documents: (await documentsOf(db, ctx.actor, [id])).get(id) ?? [],
  };
}

/** Removes a document from a goal; the entry itself stays. Only a person. */
export async function detachGoalDocument(
  db: Db,
  ctx: CallContext,
  id: string,
  entryId: string,
): Promise<void> {
  personFor(ctx.actor, "delete");
  await writeGoal(db, ctx, id, (tx, goal) =>
    detachDocument(tx, ctx.actor, goal, entryId),
  );
}

export interface GoalChange {
  goal: GoalRow;
  pinned?: number;
  keeper_job?: QueueResult;
}

/** What a person's change to one goal is, for the policy. */
export type GoalAction = "approve" | "reject" | "change_goal";

/** A person's change to one goal (approve, cancel, ...). Only a person. */
export async function changeGoal(
  db: Db,
  ctx: CallContext,
  id: string,
  t: Date,
  action: GoalAction,
  change: (tx: DbOrTx, goal: GoalRow) => Promise<GoalChange>,
) {
  personFor(ctx.actor, action);
  const done = await writeGoal(db, ctx, id, change);
  return {
    goal: await goalWire(db, ctx.actor, done.goal, t),
    ...(done.pinned === undefined ? {} : { pinned: done.pinned }),
    ...(done.keeper_job ? { keeper_job: done.keeper_job } : {}),
  };
}
