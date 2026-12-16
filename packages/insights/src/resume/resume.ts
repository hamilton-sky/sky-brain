// `resume` (D83): one briefing for "continue working on X" in any app. It reads the project's last
// handoffs, its work on the Board, recent decisions in memory and the health findings that touch it,
// and says what to do next. It only reads (hard rule 1); the agent decides and the person approves.
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import type { HealthFinding } from "@sky-brain/shared/health";
import type {
  Resume,
  ResumeDecision,
  ResumeQuery,
  ResumeTask,
} from "@sky-brain/shared/handoffs";
import type { SearchQuery } from "@sky-brain/shared/memory";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { listProjects } from "@sky-brain/board/projects/projects-use-cases";
import { recentHandoffs } from "@sky-brain/board/handoffs/handoffs";
import {
  projectActivity,
  projectState,
} from "@sky-brain/board/handoffs/project-state";
import { listReady } from "@sky-brain/board/tasks/ready";
import { brainFor, healthReport } from "../health/health.ts";
import { renderResume } from "./resume-text.ts";

const WEEK = 7 * 86_400_000;
const KEEPERS_SLUG = "keepers";

/** Memory search as the caller (hybrid when the server has embeddings, D47). */
export type SearchFn = (
  ctx: CallContext,
  query: SearchQuery,
  t: Date,
) => Promise<{
  entries: {
    id: string;
    title: string;
    summary: string;
    trust: string;
    updated_at: string;
  }[];
}>;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9֐-׿]+/g, "");

/** The project asked for by id or name, else the one with the newest activity. */
function pickProject<P extends { id: string; name: string; slug: string }>(
  projects: P[],
  activity: Map<string, Date>,
  query: ResumeQuery,
): P {
  const notFound = () => new HttpError(404, "not_found", "No such project.");
  if (query.project_id !== undefined) {
    const p = projects.find((x) => x.id === query.project_id);
    if (!p) throw notFound();
    return p;
  }
  if (query.project !== undefined) {
    const want = norm(query.project);
    const exact = projects.find(
      (p) => norm(p.name) === want || norm(p.slug) === want,
    );
    const loose = projects.find(
      (p) =>
        want.length > 0 &&
        (norm(p.name).includes(want) || want.includes(norm(p.name))),
    );
    const p = exact ?? loose;
    if (!p) throw notFound();
    return p;
  }
  const sorted = [...projects].sort(
    (a, b) => +(activity.get(b.id) ?? 0) - +(activity.get(a.id) ?? 0),
  );
  if (!sorted[0]) throw notFound();
  return sorted[0];
}

/** The one next step: the handoff's, unless the Board says something more urgent. */
function nextAction(
  r: Omit<Resume, "next_action" | "evidence" | "text">,
): string {
  const alert = r.health.findings.find((f) => f.level === "alert");
  const work = nextWork(r);
  return alert ? `First tell the person: ${alert.text} Then: ${work}` : work;
}

function nextWork(
  r: Omit<Resume, "next_action" | "evidence" | "text">,
): string {
  const h = r.last_handoff;
  const newestTask = [...r.recently_done, ...r.in_progress, ...r.blocked]
    .map((t) => +new Date(t.at))
    .reduce((a, b) => Math.max(a, b), 0);
  if (h && +new Date(h.created_at) >= newestTask) {
    return `${h.next} (from the last handoff, by ${h.author})`;
  }
  if (r.blocked[0])
    return `Look at the failed task "${r.blocked[0].title}" (${r.blocked[0].goal}).`;
  if (r.ready[0])
    return `Claim the ready task "${r.ready[0].title}" (${r.ready[0].goal}).`;
  if (r.waiting_for_person[0]) {
    return `Ask the person to approve "${r.waiting_for_person[0].title}": ${r.waiting_for_person[0].why}.`;
  }
  if (h) return `${h.next} (from the last handoff, by ${h.author})`;
  return "Nothing is open here: ask the person what to work on, then plan it as a goal.";
}

export async function resume(
  db: Db,
  ctx: CallContext,
  query: ResumeQuery,
  now: Date,
  search: SearchFn,
): Promise<Resume> {
  const ws = await brainFor(db, ctx, query.workspace_id);
  const all = (await listProjects(db, ctx, ws)).projects.filter(
    (p) => p.slug !== KEEPERS_SLUG,
  );
  const activity = await projectActivity(
    db,
    all.map((p) => p.id),
  );
  const project = pickProject(all, activity, query);
  const [handoffs, state, ready, health] = await Promise.all([
    recentHandoffs(db, ctx.actor, project.id, 3),
    projectState(db, ctx.actor, project.id, now),
    listReady(db, ctx, { project_id: project.id, limit: 3 }, now),
    healthReport(db, ctx, ws, now),
  ]);
  const goalTitles = new Map(
    [...state.recently_done, ...state.in_progress, ...state.blocked].map(
      (t) => [t.goal_id, t.goal],
    ),
  );
  const readyTasks: ResumeTask[] = ready.tasks.map((t) => ({
    task_id: t.id,
    goal_id: t.goal_id,
    goal: goalTitles.get(t.goal_id) ?? "",
    title: t.title,
    note: null,
    at: t.updated_at,
  }));
  const touches = (f: HealthFinding) =>
    f.level === "alert" ||
    f.refs.some((ref) => state.ids.has(ref.slice(ref.indexOf(":") + 1)));
  const findings = health.indicators.flatMap((i) => i.findings).filter(touches);
  let decisions: ResumeDecision[] = [];
  try {
    const hits = await search(
      ctx,
      { q: project.name, kind: "decision", workspace_id: ws, limit: 5 },
      now,
    );
    decisions = hits.entries.map((e) => ({
      entry_id: e.id,
      title: e.title,
      summary: e.summary,
      trust: e.trust,
      updated_at: e.updated_at,
    }));
  } catch {
    decisions = [];
  }
  const base = {
    workspace_id: ws,
    project: { id: project.id, name: project.name, slug: project.slug },
    other_projects: all
      .filter((p) => p.id !== project.id)
      .map((p) => ({ p, at: activity.get(p.id) }))
      .filter((x) => x.at && +now - +x.at <= WEEK)
      .sort((a, b) => +b.at! - +a.at!)
      .map(({ p, at }) => ({
        id: p.id,
        name: p.name,
        last_activity: at!.toISOString(),
      })),
    last_handoff: handoffs[0] ?? null,
    earlier_handoffs: handoffs.slice(1),
    recently_done: state.recently_done,
    in_progress: state.in_progress,
    blocked: state.blocked,
    waiting_for_person: state.waiting_for_person,
    ready: readyTasks,
    recent_decisions: decisions,
    health: {
      level: findings.some((f) => f.level === "alert")
        ? ("alert" as const)
        : findings.length > 0
          ? ("warn" as const)
          : ("ok" as const),
      findings,
    },
  };
  const evidence = [
    ...(base.last_handoff?.refs ?? []),
    ...state.recently_done
      .map((t) => t.note)
      .filter((n): n is string => !!n && n.startsWith("http")),
    ...decisions.map((d) => `entry:${d.entry_id}`),
  ];
  const withNext = {
    ...base,
    next_action: nextAction(base),
    evidence: [...new Set(evidence)].slice(0, 20),
  };
  return { ...withNext, text: renderResume(withNext) };
}
