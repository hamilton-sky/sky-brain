// The identity lens (D30, D44, D64): an agent may pass `identity` on a memory call to work under
// one of the person's identities for that call, picked from the session's context (whoami lists
// them). Identities are stored as hats; `hat` stays accepted as the old name of the argument. A
// lens only narrows what the agent sees, so it is safe to take from the model. An app the person
// bound to an identity is walled in: it may name only that one, and any other is refused.
import type { Actor } from "@sky-brain/shared/actor";
import { HatSlugSchema } from "@sky-brain/shared/hats";
import { eq } from "drizzle-orm";
import type { Db } from "@sky-brain/db/client";
import { hats } from "@sky-brain/db/schema";
import { hatsOwnedBy } from "../agents/agent-roster.ts";
import type { BoardCall } from "./board-dispatch.ts";

/** The `identity` argument every memory tool takes (and `hat`, its old name). */
export const identityArgs = {
  identity: HatSlugSchema.optional().describe(
    "The identity (from whoami's identities) to work under for this call: you see the shared " +
      "self plus that identity's part, and what you capture records it. Pick the one that fits " +
      "the person's request; ask them when you cannot tell. Leave out for none.",
  ),
  hat: HatSlugSchema.optional().describe("Old name of identity; use identity."),
};

/** The identity a call names, under either name of the argument. */
export const identityOf = (args: { identity?: string; hat?: string }) =>
  args.identity ?? args.hat;

/** The caller for one call, under the identity it names (or as it is, when it names none). */
export type CallFor = (hat: string | undefined) => Promise<BoardCall>;

const refuse =
  (status: number, code: string, message: string): BoardCall =>
  () =>
    Promise.resolve({ status, body: { error: { code, message } } });

export function hatLens(
  db: Db,
  actor: Actor,
  forActor: (a: Actor) => BoardCall,
): CallFor {
  const plain = forActor(actor);
  return async (slug) => {
    if (slug === undefined || actor.kind !== "agent") return plain;
    if (actor.hat) {
      return slug === actor.hat.slug
        ? plain
        : refuse(
            403,
            "identity_bound",
            `This app always works under the ${actor.hat.name} identity; the person set that on the Agents page.`,
          );
    }
    // Only a hat of a brain the person owns (hard rule 4).
    const [hat] = await hatsOwnedBy(
      db,
      actor.on_behalf_of,
      eq(hats.slug, slug),
    ).limit(1);
    if (!hat) {
      return refuse(
        404,
        "no_such_identity",
        "No identity by that name; see whoami.",
      );
    }
    return forActor({ ...actor, hat });
  };
}
