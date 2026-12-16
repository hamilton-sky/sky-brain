// How each agent's Board work went (D85): tasks claimed, done, failed, given back, lost to an expired
// lease, and redone (failed, then done later). Counted from the append-only task events of the
// projects the caller may see (D80), so the numbers are outside evidence, not the agent's say.
import { and, eq, gt, inArray } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { taskEvents, tasks } from "@sky-brain/db/schema";

export interface BoardPerformance {
  /** `mcp/claude.ai/builder`: the signing role is part of the name (D69). */
  agent: string;
  claimed: number;
  done: number;
  failed: number;
  released: number;
  /** Leases that ran out and were taken back. */
  expired: number;
  /** Tasks that failed under any agent and that this agent later finished. */
  redone: number;
  /** Failed events with their time, for before/after a lesson. */
  failures: Date[];
  last_at: string | null;
}

export async function boardPerformance(
  db: DbOrTx,
  workspaceId: string,
  projectIds: string[],
  since: Date,
): Promise<BoardPerformance[]> {
  if (projectIds.length === 0) return [];
  const rows = await db
    .select({
      taskId: taskEvents.taskId,
      kind: taskEvents.kind,
      actor: taskEvents.actor,
      at: taskEvents.at,
      details: taskEvents.details,
    })
    .from(taskEvents)
    .innerJoin(tasks, eq(tasks.id, taskEvents.taskId))
    .where(
      and(
        eq(taskEvents.workspaceId, workspaceId),
        inArray(tasks.projectId, projectIds),
        gt(taskEvents.at, since),
      ),
    )
    .orderBy(taskEvents.at);
  const byAgent = new Map<string, BoardPerformance>();
  const failedTasks = new Set<string>();
  const entry = (agent: string): BoardPerformance =>
    byAgent.get(agent) ??
    ({
      agent,
      claimed: 0,
      done: 0,
      failed: 0,
      released: 0,
      expired: 0,
      redone: 0,
      failures: [],
      last_at: null,
    } satisfies BoardPerformance);
  for (const r of rows) {
    // A lease that ran out counts against the agent that held it, not the one that took it over.
    const from = r.details["from_actor"];
    if (
      r.kind === "reclaimed" &&
      typeof from === "string" &&
      from.startsWith("agent:")
    ) {
      const lost = entry(from.slice("agent:".length));
      lost.expired += 1;
      byAgent.set(lost.agent, lost);
    }
    if (!r.actor.startsWith("agent:")) continue;
    const p = entry(r.actor.slice("agent:".length));
    if (r.kind === "claimed") p.claimed += 1;
    if (r.kind === "released") p.released += 1;
    if (r.kind === "failed") {
      p.failed += 1;
      p.failures.push(r.at);
      failedTasks.add(r.taskId);
    }
    if (r.kind === "done") {
      p.done += 1;
      if (failedTasks.has(r.taskId)) p.redone += 1;
    }
    p.last_at = r.at.toISOString();
    byAgent.set(p.agent, p);
  }
  return [...byAgent.values()].sort((a, b) => b.claimed - a.claimed);
}
