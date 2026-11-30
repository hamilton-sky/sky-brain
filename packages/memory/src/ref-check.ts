// Entry refs must point at real entries (D76). An agent that links its write to `entry:<id>`
// (a Consolidator gist, a Coach lesson, a still-true check) must name an entry that exists in
// the same brain; a made-up or mistyped id is refused, so "why do we believe this?" can always
// be replayed. Only agents are checked: a person's own copy (D70) carries refs already stored.
import type { Actor } from "@sky-brain/shared/actor";
import { and, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";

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
  if (ids.length === 0) return;
  const found = await tx
    .select({ id: entries.id })
    .from(entries)
    .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, ids)));
  const known = new Set(found.map((r) => r.id.toLowerCase()));
  for (const [i, ref] of refs.entries()) {
    const m = ENTRY_REF.exec(ref.trim());
    if (m && !known.has(m[1]!.toLowerCase())) throw unknownRef(i, ref);
  }
}
