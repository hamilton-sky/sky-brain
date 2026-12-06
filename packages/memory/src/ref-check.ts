// Entry refs must point at real entries (D76). An agent that links its write to `entry:<id>`
// (a Consolidator gist, a Coach lesson, a still-true check) must name an entry that exists in
// the same brain; a made-up or mistyped id is refused, so "why do we believe this?" can always
// be replayed. Only agents are checked: a person's own copy (D70) carries refs already stored.
import type { Actor } from "@sky-brain/shared/actor";
import { and, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, memories, members } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";

import {
  entryInScope,
  entryTrustVisible,
  memberOfEntryWorkspace,
} from "./entry-visibility.ts";

const ENTRY_REF = /^entry:(.*)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The ids of the `entry:` refs, and `bad`: the index of the first one that is not a full id. */
function entryRefIds(refs: string[]): { ids: string[]; bad?: number } {
  const ids: string[] = [];
  for (const [i, ref] of refs.entries()) {
    const m = ENTRY_REF.exec(ref.trim());
    if (!m) continue;
    if (!UUID.test(m[1]!)) return { ids, bad: i };
    ids.push(m[1]!.toLowerCase());
  }
  return { ids };
}

const unknownRef = (i: number, ref: string) =>
  new HttpError(
    400,
    "unknown_ref",
    `refs.${i} (${ref.slice(0, 60)}) names no entry in this brain. Copy entry ids exactly from search or get.`,
    { field: `refs.${i}` },
  );

async function visibleRefIds(
  db: DbOrTx,
  actor: Actor,
  ids: string[],
  workspaceId?: string,
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const found = await db
    .select({ id: entries.id })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        workspaceId ? eq(entries.workspaceId, workspaceId) : undefined,
        inArray(entries.id, ids),
        entryInScope(actor),
        entryTrustVisible(actor),
      ),
    );
  return new Set(found.map(({ id }) => id));
}

function linkedId(ref: string): string | undefined {
  const id = ENTRY_REF.exec(ref.trim())?.[1];
  return id && UUID.test(id) ? id.toLowerCase() : undefined;
}

/** Accessible structured entry links, found in one query for a page of results. */
export async function entryRefFilter(db: DbOrTx, actor: Actor, refs: string[]) {
  const ids = new Set(refs.map(linkedId).filter((id) => id !== undefined));
  const visible = await visibleRefIds(db, actor, [...ids]);
  return (ref: string): boolean => {
    const id = linkedId(ref);
    return id === undefined || visible.has(id);
  };
}

/** Refuses an agent's `entry:` ref that is malformed or names no entry in `workspaceId`. */
export async function assertEntryRefs(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  refs: string[],
): Promise<void> {
  if (actor.kind !== "agent") return;
  const { ids, bad } = entryRefIds(refs);
  if (bad !== undefined) throw unknownRef(bad, refs[bad]!);
  const known = await visibleRefIds(tx, actor, ids, workspaceId);
  for (const [i, ref] of refs.entries()) {
    const m = ENTRY_REF.exec(ref.trim());
    if (m && !known.has(m[1]!.toLowerCase())) throw unknownRef(i, ref);
  }
}
