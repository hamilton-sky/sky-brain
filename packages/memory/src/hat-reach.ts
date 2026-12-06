// What a hat lets an agent see (D30, D44): the shared self plus the active hat's part. A memory
// with no hat is shared across hats; an About me entry with no hat tags is the shared self.
// People and agents without a hat see everything they saw before. A hat only ever narrows.
import type { Actor } from "@sky-brain/shared/actor";
import { eq, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { coreEntryHats, entries, memories } from "@sky-brain/db/schema";

/** The hat the caller works under, if any. */
export function activeHatId(actor: Actor): string | undefined {
  return actor.kind === "agent" ? actor.hat?.id : undefined;
}

/** For a query that joins `memories`: only memories shared or of the active hat. */
export function memoryInHat(actor: Actor): SQL | undefined {
  const hat = activeHatId(actor);
  return hat ? or(isNull(memories.hatId), eq(memories.hatId, hat)) : undefined;
}

/** Self-memory entries follow their own identity tags. */
export function coreEntryInHat(actor: Actor): SQL | undefined {
  const hat = activeHatId(actor);
  if (!hat) return undefined;
  const tagged = sql`exists (select 1 from ${coreEntryHats} where ${coreEntryHats.entryId} = ${entries.id})`;
  const taggedHere = sql`exists (select 1 from ${coreEntryHats} where ${coreEntryHats.entryId} = ${entries.id} and ${coreEntryHats.hatId} = ${hat})`;
  return or(ne(entries.layer, "core"), sql`not ${tagged}`, taggedHere);
}
