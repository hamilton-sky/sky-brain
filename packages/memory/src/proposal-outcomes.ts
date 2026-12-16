// What became of each agent's proposals, and the lessons it was taught (D85). Counted from the
// entries themselves: the person's yes or no is the outside signal the Coach needs (rejections and
// lessons, never an agent's own report). The caller's entry scope applies (membership, identity).
import type { Actor } from "@sky-brain/shared/actor";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, memories, members } from "@sky-brain/db/schema";
import { entryInScope, memberOfEntryWorkspace } from "./entry-visibility.ts";

export interface ProposalOutcomes {
  agent: string;
  approved: number;
  rejected: number;
  pending: number;
}

export interface AgentLessons {
  /** The profile slug the lessons are skills of (D54). */
  for_agent: string;
  count: number;
  newest_at: Date;
}

export async function proposalOutcomes(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  since: Date,
): Promise<ProposalOutcomes[]> {
  const n = (trust: string) =>
    sql<number>`count(*) filter (where ${entries.trust} = ${trust})::int`;
  return db
    .select({
      agent: entries.author,
      approved: n("approved"),
      rejected: n("rejected"),
      pending: n("proposed"),
    })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        eq(entries.workspaceId, workspaceId),
        eq(entries.authorKind, "agent"),
        gt(entries.createdAt, since),
        entryInScope(actor),
      ),
    )
    .groupBy(entries.author);
}

export async function agentLessons(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
): Promise<AgentLessons[]> {
  return db
    .select({
      for_agent: sql<string>`${entries.forAgent}`,
      count: sql<number>`count(*)::int`,
      newest_at: sql<Date>`max(${entries.updatedAt})`.mapWith(
        (v: string | Date) => new Date(v),
      ),
    })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        eq(entries.workspaceId, workspaceId),
        eq(entries.trust, "approved"),
        isNotNull(entries.forAgent),
        entryInScope(actor),
      ),
    )
    .groupBy(entries.forAgent);
}
