// The health report (D82): one read across the brain's parts, for the home screen, the `health`
// tool and every `resume`. It only reads: a finding is for the person to act on, never a command
// (hard rule 1). Membership is checked first (404 for another brain, hard rule 4), and each part
// keeps its own visibility rules (identity wall D80, entry scope, approval visibility).
import {
  HEALTH_LIMITS as L,
  indicatorOf,
  worstLevel,
  type HealthFinding,
  type HealthReport,
} from "@sky-brain/shared/health";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { defaultWorkspace } from "@sky-brain/memory/memories";
import {
  knowledgeFindings,
  memoryFindings,
} from "@sky-brain/memory/memory-health";
import { decisionFindings } from "@sky-brain/memory/relations/decisions";
import {
  agentFindings,
  projectFindings,
  visibleProjects,
} from "@sky-brain/board/health/board-health";
import {
  listPending,
  listRecent,
} from "@sky-brain/approvals/approvals/approvals-service";

const MINUTE = 60_000;

/** The brain named, or the caller's own; 404 unless the caller's person is a member. */
export async function brainFor(
  db: DbOrTx,
  ctx: CallContext,
  workspaceId: string | undefined,
): Promise<string> {
  const id = workspaceId ?? (await defaultWorkspace(db, ctx.actor));
  const scope = await resolveScope(db, ctx.actor, { workspace_id: id });
  return scope.workspaceId;
}

/** Pending requests (and any about to expire) and requests that expired unanswered this week. */
async function approvalFindings(
  db: Db,
  ctx: CallContext,
  workspaceId: string,
  now: Date,
): Promise<HealthFinding[]> {
  const out: HealthFinding[] = [];
  const pending = (await listPending(db, ctx, now)).filter(
    (v) => v.row.workspaceId === workspaceId,
  );
  const soon = pending.filter(
    (v) => +v.row.expiresAt - +now <= L.expiringMinutes * MINUTE,
  );
  if (soon.length > 0) {
    out.push({
      code: "approval_expiring",
      level: "warn",
      text: `${soon.length} approval request${soon.length === 1 ? "" : "s"} expire within ${L.expiringMinutes} minutes.`,
      refs: soon.map((v) => `approval:${v.row.id}`),
    });
  }
  const rest = pending.filter((v) => !soon.includes(v));
  if (rest.length > 0) {
    out.push({
      code: "approval_pending",
      level: "warn",
      text: `${rest.length} approval request${rest.length === 1 ? "" : "s"} wait for you.`,
      refs: rest.map((v) => `approval:${v.row.id}`),
    });
  }
  const lapsed = (await listRecent(db, ctx, now, 24 * 7)).filter(
    (v) =>
      v.row.workspaceId === workspaceId &&
      (v.row.status === "expired" ||
        (v.row.status === "pending" && +v.row.expiresAt <= +now)),
  );
  if (lapsed.length > 0) {
    out.push({
      code: "approval_expired",
      level: "warn",
      text: `${lapsed.length} approval request${lapsed.length === 1 ? "" : "s"} expired unanswered this week; the agent must ask again.`,
      refs: lapsed.slice(0, 10).map((v) => `approval:${v.row.id}`),
    });
  }
  return out;
}

export async function healthReport(
  db: Db,
  ctx: CallContext,
  workspaceId: string | undefined,
  now: Date,
): Promise<HealthReport> {
  const ws = await brainFor(db, ctx, workspaceId);
  const projects = await visibleProjects(db, ctx, ws);
  const [agents, work, approvals, memory, decisions, knowledge] =
    await Promise.all([
      agentFindings(db, ctx, ws, projects.keepersId, now),
      projectFindings(
        db,
        projects.work.map((p) => p.id),
        now,
      ),
      approvalFindings(db, ctx, ws, now),
      memoryFindings(db, ctx.actor, ws, now),
      decisionFindings(db, ctx.actor, ws, now),
      knowledgeFindings(db, ctx.actor, ws, now),
    ]);
  const indicators = [
    indicatorOf("agents", agents, "Keepers and heartbeat running"),
    indicatorOf("projects", work, "No blocked or abandoned work"),
    indicatorOf("approvals", approvals, "Nothing waiting for you"),
    indicatorOf("memory", [...memory, ...decisions], "Memory in order"),
    indicatorOf("knowledge", knowledge, "No open questions"),
  ];
  return {
    workspace_id: ws,
    checked_at: now.toISOString(),
    level: worstLevel(indicators.map((i) => i.level)),
    indicators,
  };
}
