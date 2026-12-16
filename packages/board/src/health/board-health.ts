// The Board's part of the health report (D82): projects (failed and blocked tasks, abandoned goals,
// drafts and new tasks waiting for the person) and agents (the heartbeat and Keeper jobs nobody
// picks up). Only the projects the caller may see count (D80): an agent under an identity sees its
// own identity's work and shared work, never another identity's titles.
import {
  HEALTH_LIMITS as L,
  type HealthFinding,
} from "@sky-brain/shared/health";
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  max,
  ne,
  or,
} from "drizzle-orm";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, tasks } from "@sky-brain/db/schema";
import { listProjects } from "../projects/projects-use-cases.ts";
import { keepersView } from "../keepers/keepers-use-cases.ts";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const KEEPERS_SLUG = "keepers";

const ago = (now: Date, ms: number) => new Date(+now - ms);
const days = (ms: number) => Math.max(1, Math.round(ms / DAY));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export interface VisibleProjects {
  /** Every project the caller sees in this brain but the Keepers' own. */
  work: { id: string; name: string }[];
  keepersId: string | null;
}

/** The projects of one brain the caller may see (membership and identity wall, D80). */
/** A pending task on an approved goal whose text the person has not approved (yet, or since a change). */
export const taskNeedsApproval = and(
  eq(goals.status, "approved"),
  eq(tasks.status, "pending"),
  or(isNull(tasks.approvedHash), ne(tasks.approvedHash, tasks.textHash)),
);

export async function visibleProjects(
  db: DbOrTx,
  ctx: CallContext,
  workspaceId: string,
): Promise<VisibleProjects> {
  const { projects } = await listProjects(db, ctx, workspaceId);
  return {
    work: projects
      .filter((p) => p.slug !== KEEPERS_SLUG)
      .map((p) => ({ id: p.id, name: p.name })),
    keepersId: projects.find((p) => p.slug === KEEPERS_SLUG)?.id ?? null,
  };
}

/** Failed and blocked tasks, abandoned goals, drafts and new tasks waiting for the person. */
export async function projectFindings(
  db: DbOrTx,
  projectIds: string[],
  now: Date,
): Promise<HealthFinding[]> {
  if (projectIds.length === 0) return [];
  const out: HealthFinding[] = [];
  const live = and(
    inArray(goals.projectId, projectIds),
    isNull(goals.archivedAt),
  );

  const failed = await db
    .select({ id: tasks.id, title: tasks.title, status: tasks.status })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(
      and(
        live,
        eq(goals.status, "approved"),
        inArray(tasks.status, ["failed", "blocked"]),
        gt(tasks.updatedAt, ago(now, L.failedLookbackDays * DAY)),
      ),
    )
    .orderBy(desc(tasks.updatedAt))
    .limit(50);
  for (const t of failed) {
    out.push({
      code: t.status === "failed" ? "task_failed" : "task_blocked",
      level: "warn",
      text:
        t.status === "failed"
          ? `Task failed: ${t.title}`
          : `Task blocked by a failed task before it: ${t.title}`,
      refs: [`task:${t.id}`],
    });
  }

  // Abandoned: approved, work left, and no task touched for abandonedDays.
  const open = await db
    .select({
      id: goals.id,
      title: goals.title,
      approvedAt: goals.approvedAt,
    })
    .from(goals)
    .innerJoin(tasks, eq(tasks.goalId, goals.id))
    .where(
      and(
        live,
        eq(goals.status, "approved"),
        inArray(tasks.status, ["pending", "in_progress"]),
      ),
    )
    .groupBy(goals.id, goals.title, goals.approvedAt);
  for (const g of open) {
    const lastTouch = await db
      .select({ at: max(tasks.updatedAt) })
      .from(tasks)
      .where(eq(tasks.goalId, g.id))
      .then((r) => r[0]?.at ?? g.approvedAt);
    if (lastTouch && +now - +lastTouch >= L.abandonedDays * DAY) {
      out.push({
        code: "goal_abandoned",
        level: "warn",
        text: `No progress for ${days(+now - +lastTouch)} days: ${g.title}`,
        refs: [`goal:${g.id}`],
      });
    }
  }

  const drafts = await db
    .select({ id: goals.id, title: goals.title, createdAt: goals.createdAt })
    .from(goals)
    .where(
      and(
        live,
        eq(goals.status, "draft"),
        lt(goals.createdAt, ago(now, L.draftWaitDays * DAY)),
      ),
    )
    .orderBy(goals.createdAt);
  for (const g of drafts) {
    out.push({
      code: "draft_waiting",
      level: "warn",
      text: `Draft goal waiting ${days(+now - +g.createdAt)} days for your approval: ${g.title}`,
      refs: [`goal:${g.id}`],
    });
  }

  // New tasks on an approved goal that the person has not approved yet.
  const unapproved = await db
    .select({ goalId: goals.id, title: goals.title })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(and(live, taskNeedsApproval));
  const byGoal = new Map<string, { title: string; n: number }>();
  for (const r of unapproved) {
    const g = byGoal.get(r.goalId) ?? { title: r.title, n: 0 };
    g.n += 1;
    byGoal.set(r.goalId, g);
  }
  for (const [id, g] of byGoal) {
    out.push({
      code: "tasks_need_approval",
      level: "warn",
      text: `${plural(g.n, "new task")} wait for your approval: ${g.title}`,
      refs: [`goal:${id}`],
    });
  }
  return out;
}

/** The heartbeat and the Keeper jobs: is anyone picking the Keepers' work up? */
export async function agentFindings(
  db: DbOrTx,
  ctx: CallContext,
  workspaceId: string,
  keepersId: string | null,
  now: Date,
): Promise<HealthFinding[]> {
  const out: HealthFinding[] = [];
  const view = await keepersView(db, ctx, workspaceId, now);
  const on = view.keepers.filter((k) => k.mode !== "off" && !k.paused);
  if (on.length > 0) {
    const at = view.heartbeat_at ? new Date(view.heartbeat_at) : null;
    if (!at) {
      out.push({
        code: "heartbeat_never",
        level: "alert",
        text: "The Keeper heartbeat has never checked in: no routine is running the Keepers.",
        refs: on.map((k) => `keeper:${k.keeper}`),
      });
    } else if (+now - +at >= L.heartbeatStaleHours * HOUR) {
      const hours = Math.round((+now - +at) / HOUR);
      out.push({
        code: "heartbeat_stale",
        level: "alert",
        text:
          hours >= 48
            ? `The Keeper heartbeat last checked in ${days(+now - +at)} days ago.`
            : `The Keeper heartbeat last checked in ${hours} hours ago.`,
        refs: on.map((k) => `keeper:${k.keeper}`),
      });
    }
  }
  for (const k of view.keepers) {
    if (k.waiting.length > 0) {
      out.push({
        code: "keeper_waiting_for_you",
        level: "warn",
        text: `${k.name}: ${plural(k.waiting.length, "job")} wait for your Approve on the Keepers page.`,
        refs: [`keeper:${k.keeper}`],
      });
    }
  }
  if (keepersId) {
    const stuck = await db
      .select({ id: tasks.id, title: tasks.title, createdAt: tasks.createdAt })
      .from(tasks)
      .where(
        and(
          eq(tasks.projectId, keepersId),
          eq(tasks.status, "pending"),
          eq(tasks.approvedHash, tasks.textHash),
          lt(tasks.createdAt, ago(now, L.keeperJobWaitHours * HOUR)),
        ),
      )
      .orderBy(tasks.createdAt)
      .limit(50);
    if (stuck.length > 0) {
      const oldest = stuck[0]!;
      out.push({
        code: "keeper_jobs_stuck",
        level: "alert",
        text: `${plural(stuck.length, "Keeper job")} ready but not picked up, the oldest for ${days(+now - +oldest.createdAt)} days.`,
        refs: stuck.slice(0, 10).map((t) => `task:${t.id}`),
      });
    }
  }
  return out;
}
