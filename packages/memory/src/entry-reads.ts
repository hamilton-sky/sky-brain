// Reads that keep the entry rules every read keeps (membership, identity, Self-memory): the shared
// condition, and the newest live entries of one brain, for the health report and decision views.
import type { Actor } from "@sky-brain/shared/actor";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, memories, members } from "@sky-brain/db/schema";
import type { EntryRow } from "./entries-service.ts";
import {
  entryInScope,
  entryTrustVisible,
  memberOfEntryWorkspace,
} from "./entry-visibility.ts";

/** Entries of `workspaceId` within the caller's scope, plus any extra conditions. */
export function inBrainScope(
  actor: Actor,
  workspaceId: string,
  ...extra: (SQL | undefined)[]
): SQL | undefined {
  return and(
    eq(entries.workspaceId, workspaceId),
    entryInScope(actor),
    ...extra,
  );
}

/**
 * Proposed and approved entries of one brain the caller may read (an agent sees what search
 * shows it), newest first by `order`.
 */
export async function liveEntries(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  opts: { where?: SQL; order: "seq" | "updated"; limit: number },
): Promise<EntryRow[]> {
  return db
    .select({ entry: entries })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      inBrainScope(
        actor,
        workspaceId,
        inArray(entries.trust, ["proposed", "approved"]),
        entryTrustVisible(actor),
        opts.where,
      ),
    )
    .orderBy(desc(opts.order === "seq" ? entries.seq : entries.updatedAt))
    .limit(opts.limit)
    .then((rows) => rows.map((r) => r.entry));
}
