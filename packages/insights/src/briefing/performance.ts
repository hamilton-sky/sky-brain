// Agent performance (D85): Board outcomes, the person's yes and no on each agent's proposals, and
// whether failures dropped after the agent's newest lesson. Only outside signals count (the Coach's
// rule): finished and failed tasks, rejections and approved lessons, never an agent's own report.
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import type {
  AgentPerformance,
  PerformanceQuery,
} from "@sky-brain/shared/briefing";
import {
  boardPerformance,
  type BoardPerformance,
} from "@sky-brain/board/health/agent-performance";
import { visibleProjects } from "@sky-brain/board/health/board-health";
import {
  agentLessons,
  proposalOutcomes,
  type AgentLessons,
  type ProposalOutcomes,
} from "@sky-brain/memory/proposal-outcomes";
import { brainFor } from "../health/health.ts";

const DAY = 86_400_000;

const rate = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 100) / 100;

function empty(agent: string): BoardPerformance {
  return {
    agent,
    claimed: 0,
    done: 0,
    failed: 0,
    released: 0,
    expired: 0,
    redone: 0,
    failures: [],
    last_at: null,
  };
}

/** Failures per claim on each side of the newest lesson, inside the window. */
function lessonEffect(
  b: BoardPerformance,
  lesson: AgentLessons | undefined,
  claimsBefore: number,
  claimsAfter: number,
): [number | null, number | null] {
  if (!lesson) return [null, null];
  const before = b.failures.filter((f) => +f < +lesson.newest_at).length;
  const after = b.failures.length - before;
  return [rate(before, claimsBefore), rate(after, claimsAfter)];
}

function noteOf(p: Omit<AgentPerformance, "note">): string {
  const parts: string[] = [];
  if (p.claimed > 0) parts.push(`finished ${p.done} of ${p.claimed} claimed`);
  if (p.failed > 0) parts.push(`${p.failed} failed`);
  if (p.redone > 0) parts.push(`${p.redone} redone`);
  if (p.expired > 0) parts.push(`${p.expired} left to expire`);
  if (p.proposals.rejected > 0)
    parts.push(`${p.proposals.rejected} proposals rejected`);
  if (p.proposals.pending > 0)
    parts.push(`${p.proposals.pending} proposals waiting`);
  if (
    p.failure_rate_before_lesson !== null &&
    p.failure_rate_after_lesson !== null
  ) {
    const better = p.failure_rate_after_lesson < p.failure_rate_before_lesson;
    parts.push(
      `failures per claim ${p.failure_rate_before_lesson} before its newest lesson, ${p.failure_rate_after_lesson} after${better ? " (better)" : ""}`,
    );
  }
  const line = parts.join("; ") || "no activity";
  return line.charAt(0).toUpperCase() + line.slice(1) + ".";
}

export async function agentPerformance(
  db: Db,
  ctx: CallContext,
  query: PerformanceQuery,
  now: Date,
): Promise<{ workspace_id: string; days: number; agents: AgentPerformance[] }> {
  const ws = await brainFor(db, ctx, query.workspace_id);
  const since = new Date(+now - query.days * DAY);
  const projects = await visibleProjects(db, ctx, ws);
  const ids = [
    ...projects.work.map((p) => p.id),
    ...(projects.keepersId ? [projects.keepersId] : []),
  ];
  const [board, outcomes, lessons] = await Promise.all([
    boardPerformance(db, ws, ids, since),
    proposalOutcomes(db, ctx.actor, ws, since),
    agentLessons(db, ctx.actor, ws),
  ]);
  const byAgent = new Map<string, BoardPerformance>(
    board.map((b) => [b.agent, b]),
  );
  const proposals = new Map<string, ProposalOutcomes>(
    outcomes.map((o) => [o.agent, o]),
  );
  const agents = [...new Set([...byAgent.keys(), ...proposals.keys()])];
  const out = agents.map((agent): AgentPerformance => {
    const b = byAgent.get(agent) ?? empty(agent);
    const o = proposals.get(agent) ?? {
      agent,
      approved: 0,
      rejected: 0,
      pending: 0,
    };
    const slug = agent.split("/").pop() ?? "";
    const lesson = lessons.find((l) => l.for_agent === slug);
    // Claims are not timed here; split them in the same ratio as the window around the lesson.
    const share = lesson
      ? Math.min(1, Math.max(0, (+lesson.newest_at - +since) / (+now - +since)))
      : 0;
    const [before, after] = lessonEffect(
      b,
      lesson,
      Math.round(b.claimed * share),
      b.claimed - Math.round(b.claimed * share),
    );
    const p = {
      agent,
      claimed: b.claimed,
      done: b.done,
      failed: b.failed,
      released: b.released,
      expired: b.expired,
      redone: b.redone,
      success_rate: rate(b.done, b.done + b.failed),
      proposals: {
        approved: o.approved,
        rejected: o.rejected,
        pending: o.pending,
      },
      rejection_rate: rate(o.rejected, o.approved + o.rejected),
      lessons: lesson?.count ?? 0,
      failure_rate_before_lesson: before,
      failure_rate_after_lesson: after,
      last_at: b.last_at,
    };
    return { ...p, note: noteOf(p) };
  });
  out.sort(
    (a, b) =>
      b.claimed + b.proposals.approved - (a.claimed + a.proposals.approved),
  );
  return { workspace_id: ws, days: query.days, agents: out };
}
