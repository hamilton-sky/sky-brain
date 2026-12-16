// The daily briefing (D85): across every project the caller may see, what moved, what is stuck,
// what waits for the person, which decisions changed and how the agents are doing, as data and as
// fenced text. It only reads (hard rule 1); a Keeper or the person's routine may show it each day.
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import type {
  Briefing,
  BriefingProject,
  BriefingQuery,
} from "@sky-brain/shared/briefing";
import { listProjects } from "@sky-brain/board/projects/projects-use-cases";
import { recentHandoffs } from "@sky-brain/board/handoffs/handoffs";
import {
  projectActivity,
  projectState,
} from "@sky-brain/board/handoffs/project-state";
import { decisionsView } from "@sky-brain/memory/relations/decisions";
import { brainFor, healthReport } from "../health/health.ts";
import { agentPerformance } from "./performance.ts";
import { renderBriefing } from "./briefing-text.ts";

const DAY = 86_400_000;
const MAX_PROJECTS = 8;

export async function briefing(
  db: Db,
  ctx: CallContext,
  query: BriefingQuery,
  now: Date,
): Promise<Briefing> {
  const ws = await brainFor(db, ctx, query.workspace_id);
  const since = new Date(+now - query.days * DAY);
  const all = (await listProjects(db, ctx, ws)).projects.filter(
    (p) => p.slug !== "keepers",
  );
  const activity = await projectActivity(
    db,
    all.map((p) => p.id),
  );
  const projects: BriefingProject[] = [];
  const ranked = [...all].sort(
    (a, b) => +(activity.get(b.id) ?? 0) - +(activity.get(a.id) ?? 0),
  );
  for (const p of ranked) {
    if (projects.length >= MAX_PROJECTS) break;
    const state = await projectState(db, ctx.actor, p.id, now);
    const done = state.recently_done.filter((t) => +new Date(t.at) > +since);
    const moved = (activity.get(p.id) ?? new Date(0)) > since;
    if (
      !moved &&
      state.waiting_for_person.length === 0 &&
      state.blocked.length === 0
    )
      continue;
    const [h] = await recentHandoffs(db, ctx.actor, p.id, 1);
    projects.push({
      id: p.id,
      name: p.name,
      done,
      in_progress: state.in_progress,
      blocked: state.blocked,
      waiting_for_person: state.waiting_for_person,
      last_handoff: h
        ? {
            author: h.author,
            summary: h.summary,
            next: h.next,
            at: h.created_at,
          }
        : null,
    });
  }
  const [health, decisions, perf] = await Promise.all([
    healthReport(db, ctx, ws, now),
    decisionsView(db, ctx, { workspace_id: ws, limit: 20 }, now),
    agentPerformance(
      db,
      ctx,
      { workspace_id: ws, days: Math.max(7, query.days) },
      now,
    ),
  ]);
  const attention = health.indicators.flatMap((i) => i.findings);
  const pending = attention
    .filter(
      (f) => f.code === "approval_pending" || f.code === "approval_expiring",
    )
    .reduce((n, f) => n + f.refs.length, 0);
  const priorities = [
    ...attention.filter((f) => f.level === "alert").map((f) => f.text),
    ...attention
      .filter((f) => f.code === "approval_expiring")
      .map((f) => f.text),
    ...projects.flatMap((p) =>
      p.waiting_for_person.map(
        (w) => `${p.name}: approve "${w.title}" (${w.why}).`,
      ),
    ),
    ...projects.flatMap((p) =>
      p.blocked
        .slice(0, 1)
        .map(
          (t) =>
            `${p.name}: task "${t.title}" failed${t.note ? `: ${t.note}` : ""}.`,
        ),
    ),
    ...attention
      .filter((f) => f.code === "decisions_contradicted")
      .map((f) => f.text),
  ].slice(0, 7);
  const recent = decisions.decisions
    .filter(
      (d) => +new Date(d.updated_at) > +since || d.state === "contradicted",
    )
    .slice(0, 8)
    .map((d) => ({ entry_id: d.entry_id, title: d.title, state: d.state }));
  const base = {
    workspace_id: ws,
    generated_at: now.toISOString(),
    days: query.days,
    level: health.level,
    priorities,
    attention,
    projects,
    pending_approvals: pending,
    recent_decisions: recent,
    agents: perf.agents,
  };
  return { ...base, text: renderBriefing(base) };
}
