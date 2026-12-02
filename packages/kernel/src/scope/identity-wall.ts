// The identity wall (D80): an agent working under an identity sees only the projects and goals of
// that identity or of none. Another identity's work answers 404, as if it were not there. A
// person, or an agent with no identity, sees everything; a wall only narrows, never grants.
import type { Actor } from "@sky-brain/shared/actor";
import { eq, isNull, or, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

/** The identity an actor is walled into, or null for none. */
export function wallOf(actor: Actor): string | null {
  return actor.kind === "agent" ? (actor.hat?.id ?? null) : null;
}

/** True when work of `hatId` (null: no identity) is behind the actor's wall. */
export function behindWall(actor: Actor, hatId: string | null): boolean {
  const own = wallOf(actor);
  return own !== null && hatId !== null && hatId !== own;
}

/** A `WHERE` condition on a hat column: rows inside the actor's wall (undefined: no wall). */
export function insideWall(actor: Actor, column: AnyPgColumn): SQL | undefined {
  const own = wallOf(actor);
  return own === null ? undefined : or(isNull(column), eq(column, own));
}
