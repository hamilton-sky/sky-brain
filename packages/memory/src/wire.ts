// Entries and versions as the API returns them (packages/shared/src/memory.ts).
import type { DbOrTx } from "@sky-brain/db/client";
import type { Actor } from "@sky-brain/shared/actor";
import type { Entry, EntryVersion } from "@sky-brain/shared/memory";
import type { EntryRow, VersionRow } from "./entries-service.ts";
import { entryRefFilter } from "./ref-check.ts";

/** Resolve visible links once for all entries in the response. */
export async function entryWireFor(db: DbOrTx, actor: Actor, rows: EntryRow[]) {
  const showRef = await entryRefFilter(
    db,
    actor,
    rows.flatMap((row) => row.refs),
  );
  return (row: EntryRow, withBody: boolean) =>
    entryWire(row, withBody, showRef);
}

export async function entryResponse(
  db: DbOrTx,
  actor: Actor,
  row: EntryRow,
  withBody: boolean,
) {
  const render = await entryWireFor(db, actor, [row]);
  return { entry: render(row, withBody) };
}

/** The wire entry; `withBody` adds the body (search results carry the summary only). */
function entryWire(
  row: EntryRow,
  withBody: boolean,
  showRef: (ref: string) => boolean,
): Entry {
  return {
    id: row.id,
    seq: row.seq,
    workspace_id: row.workspaceId,
    memory_id: row.memoryId,
    layer: row.layer,
    kind: row.kind,
    topic: row.topic,
    memory_type: row.memoryType,
    for_agent: row.forAgent,
    trust: row.trust,
    title: row.title,
    summary: row.summary,
    summary_source: row.summarySource,
    questions: row.questions,
    refs: row.refs.filter(showRef),
    version: row.version,
    author_kind: row.authorKind,
    author: row.author,
    on_behalf_of: row.onBehalfOf,
    source: row.source,
    quarantined_because: row.quarantinedBecause,
    expires_at: row.expiresAt?.toISOString() ?? null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    ...(withBody ? { body: row.body } : {}),
  };
}

export function versionWire(row: VersionRow): EntryVersion {
  return {
    version: row.version,
    kind: row.kind,
    topic: row.topic,
    memory_type: row.memoryType,
    for_agent: row.forAgent,
    title: row.title,
    body: row.body,
    summary: row.summary,
    summary_source: row.summarySource,
    author_kind: row.authorKind,
    author: row.author,
    created_at: row.createdAt.toISOString(),
  };
}
