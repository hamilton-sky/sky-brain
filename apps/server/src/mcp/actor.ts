// The bearer-JWT ActorResolver for /mcp only (spec.md Decisions -> What actor an MCP token
// yields): an agent acting for the token's subject, named by the ClientIdentityResolver (D50)
// whether the client registered with CIMD or DCR, so `requirePerson` (kernel/policy) refuses MCP callers
// (CLAUDE.md hard rule 3) and `personOf` still gives the person.
import { ActorSchema, type Actor } from "@sky-brain/shared/actor";
import type { DbOrTx } from "@sky-brain/db/client";
import { resolveClientIdentity } from "./client-identity.ts";

/** The verified claims of an access token; undefined when they do not name a person and client. */
export async function actorFromMcpClaims(
  db: DbOrTx,
  claims: Record<string, unknown>,
): Promise<Actor | undefined> {
  const { sub, azp } = claims;
  if (typeof sub !== "string" || typeof azp !== "string") return undefined;
  const client = await resolveClientIdentity(db, azp);
  if (!client) return undefined;
  const parsed = ActorSchema.safeParse({
    kind: "agent",
    agent_id: client.agentId,
    on_behalf_of: sub,
  });
  return parsed.success ? parsed.data : undefined;
}
