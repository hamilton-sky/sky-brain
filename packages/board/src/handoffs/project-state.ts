// A project's work as `resume` shows it (D83): what was done lately, what runs, what failed, and
// what waits for the person. The caller passes a project it has already been shown (membership,
// identity wall); goals behind the agent's wall are still left out here, as everywhere (D80).
import type { Actor } from "@sky-brain/shared/actor";
import type { ResumeTask } from "@sky-brain/shared/handoffs";
import { and, desc, eq, gt, inArray, isNull, max, ne, or } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, handoffs, tasks } from "@sky-brain/db/schema";
import { insideWall } from "@sky-brain/kernel/scope/identity-wall";

const DAY = 86_400_000;
const DONE_DAYS = 7;
const BLOCKED_DAYS = 30;
const LIST = 5;

export interface ProjectState {
  recently_done: ResumeTask[];
  in_progress: ResumeTask[];
  blocked: ResumeTask[];
  waiting_for_person: { goal_id: string; title: string; why: string }[];
  /** Every goal and task id shown, so findings about them can be matched. */
  ids: Set<string>;
}

type Row = {
  task: typeof tasks.$inferSelect;
  goal: { id: string; title: string };
};

function noteOf({ task }: Row): string | null {
  if (task.status === "in_progress") {
    return task.holderActor ? `held by ${task.holderActor}` : null;
  }
  if (task.status === "failed" || task.status === "blocked") {
    return (
      task.failReason ??
      (task.status === "blocked" ? "a task it depends on failed" : null)
    );
  }
  const proof = task.proof;
  return (
    proof?.pr_url ??
    (proof?.commit ? `commit ${proof.commit}` : null) ??
    proof?.summary?.slice(0, 200) ??
    null
  );
}

const toTask = (r: Row): ResumeTask => ({
  task_id: r.task.id,
  goal_id: r.goal.id,
  goal: r.goal.title,
  title: r.task.title,
  note: noteOf(r),
  at: r.task.updatedAt.toISOString(),
});

export async function projectState(
  db: DbOrTx,
  actor: Actor,
  projectId: string,
  now: Date,
): Promise<ProjectState> {
  const live = and(
    eq(goals.projectId, projectId),
    isNull(goals.archivedAt),
    insideWall(actor, goals.hatId),
  );
  const pick = (where: ReturnType<typeof and>) =>
    db
      .select({ task: tasks, goal: { id: goals.id, title: goals.title } })
      .from(tasks)
      .innerJoin(goals, eq(goals.id, tasks.goalId))
      .where(and(live, where))
      .orderBy(desc(tasks.updatedAt))
      .limit(LIST);
  const done = await pick(
    and(
      eq(tasks.status, "done"),
      gt(tasks.updatedAt, new Date(+now - DONE_DAYS * DAY)),
    ),
  );
  const running = await pick(eq(tasks.status, "in_progress"));
  const blocked = await pick(
    and(
      eq(goals.status, "approved"),
      inArray(tasks.status, ["failed", "blocked"]),
      gt(tasks.updatedAt, new Date(+now - BLOCKED_DAYS * DAY)),
    ),
  );
  const drafts = await db
    .select({ id: goals.id, title: goals.title })
    .from(goals)
    .where(and(live, eq(goals.status, "draft")))
    .orderBy(desc(goals.createdAt))
    .limit(LIST);
  const unpinned = await db
    .select({ id: goals.id, title: goals.title })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(
      and(
        live,
        eq(goals.status, "approved"),
        eq(tasks.status, "pending"),
        or(isNull(tasks.approvedHash), ne(tasks.approvedHash, tasks.textHash)),
      ),
    )
    .groupBy(goals.id, goals.title);
  const waiting = [
    ...drafts.map((g) => ({
      goal_id: g.id,
      title: g.title,
      why: "draft goal: approve it so work can start",
    })),
    ...unpinned.map((g) => ({
      goal_id: g.id,
      title: g.title,
      why: "new tasks wait for approval",
    })),
  ];
  const rows = [...done, ...running, ...blocked];
  const ids = new Set<string>([
    ...rows.flatMap((r) => [r.task.id, r.goal.id]),
    ...waiting.map((w) => w.goal_id),
  ]);
  return {
    recently_done: done.map(toTask),
    in_progress: running.map(toTask),
    blocked: blocked.map(toTask),
    waiting_for_person: waiting,
    ids,
  };
}

/** When each project last saw work: its newest task change or handoff. */
export async function projectActivity(
  db: DbOrTx,
  projectIds: string[],
): Promise<Map<string, Date>> {
  const out = new Map<string, Date>();
  if (projectIds.length === 0) return out;
  const bump = (id: string, at: Date | null) => {
    if (!at) return;
    const seen = out.get(id);
    if (!seen || +at > +seen) out.set(id, at);
  };
  const t = await db
    .select({ id: tasks.projectId, at: max(tasks.updatedAt) })
    .from(tasks)
    .where(inArray(tasks.projectId, projectIds))
    .groupBy(tasks.projectId);
  for (const r of t) bump(r.id, r.at);
  const h = await db
    .select({ id: handoffs.projectId, at: max(handoffs.createdAt) })
    .from(handoffs)
    .where(inArray(handoffs.projectId, projectIds))
    .groupBy(handoffs.projectId);
  for (const r of h) bump(r.id, r.at);
  return out;
}
