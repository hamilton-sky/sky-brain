import { membershipFor } from "@sky-brain/kernel/scope/selected-workspace";
import type { Actor } from "@sky-brain/shared/actor";
import type { TrustLevel } from "@sky-brain/shared/memory";
import { and, asc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import {
  entries,
  entryVersions,
  memories,
  members,
} from "@sky-brain/db/schema";
import { personOf } from "@sky-brain/kernel/actor/keys";
import { insideMemberIdentity } from "@sky-brain/kernel/scope/member-identity";
import type { Role } from "@sky-brain/shared/enums";
import type { DbOrTx } from "@sky-brain/db/client";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { coreEntryInHat, memoryInHat } from "./hat-reach.ts";
import type { EntryRow, VersionRow } from "./entries-service.ts";
import type { MemoryRow } from "./memories.ts";

export const AGENT_READABLE: TrustLevel[] = ["proposed", "approved"];

export const memberOfEntryWorkspace = (actor: Actor) =>
  and(
    eq(members.workspaceId, entries.workspaceId),
    membershipFor(personOf(actor)),
  );

export const memoryInScope = (actor: Actor) =>
  and(
    or(ne(memories.layer, "core"), eq(members.role, "owner")),
    insideMemberIdentity(members.identityIds, memories.hatId, true),
    memoryInHat(actor),
  );

/** The same workspace, identity and Self-memory rules apply to every entry query. */
export const entryInScope = (actor: Actor) =>
  and(
    eq(memories.workspaceId, entries.workspaceId),
    memoryInScope(actor),
    insideMemberIdentity(members.identityIds, entries.captureHatId),
    coreEntryInHat(actor),
  );

export const entryTrustVisible = (actor: Actor) =>
  actor.kind === "agent" ? inArray(entries.trust, AGENT_READABLE) : undefined;

/** One entry the caller may read, with its memory and their role. Agents never see held text. */
export async function findEntry(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
  options: { rejectedOutcome?: boolean } = {},
): Promise<{ entry: EntryRow; memory: MemoryRow; role: Role }> {
  const [row] = await db
    .select({ entry: entries, memory: memories, role: members.role })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        eq(entries.id, entryId),
        entryInScope(actor),
        actor.kind === "agent" && options.rejectedOutcome
          ? or(entryTrustVisible(actor), eq(entries.trust, "rejected"))
          : entryTrustVisible(actor),
      ),
    );
  if (!row) throw new HttpError(404, "not_found", "No such entry.");
  return row;
}

export async function entryVersionsOf(
  db: DbOrTx,
  actor: Actor,
  entryId: string,
): Promise<VersionRow[]> {
  const rows = await db
    .select({ version: entryVersions })
    .from(entryVersions)
    .innerJoin(entries, eq(entries.id, entryVersions.entryId))
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        eq(entries.id, entryId),
        entryInScope(actor),
        entryTrustVisible(actor),
        actor.kind === "agent"
          ? or(
              isNull(entryVersions.quarantinedBecause),
              eq(entryVersions.version, entries.version),
            )
          : undefined,
      ),
    )
    .orderBy(asc(entryVersions.version));
  return rows.map(({ version }) => version);
}
