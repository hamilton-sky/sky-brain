// The `whoami` tool (spec.md Interfaces -> whoami): the caller's email and the workspace of
// this connection. Identity comes from the verified token only, never from the arguments.
import type { Actor, AgentProfileRef, HatRef } from "@sky-brain/shared/actor";
import type { AgentMenu } from "@sky-brain/shared/agents";
import type { McpServer } from "@modelcontextprotocol/server";
import { agentMenu } from "@sky-brain/board/agents/agent-roster";
import { and, asc, eq } from "drizzle-orm";
import { personOf } from "@sky-brain/kernel/actor/keys";
import type { Db } from "@sky-brain/db/client";
import type { AppSigning } from "./role-signing.ts";
import { hats, members, user, workspaces } from "@sky-brain/db/schema";
import { membershipFor } from "@sky-brain/kernel/scope/selected-workspace";
import { insideMemberIdentity } from "@sky-brain/kernel/scope/member-identity";

export interface Whoami {
  email: string;
  user_id: string;
  workspaces: {
    id: string;
    name: string;
    role: string;
    identity_ids: string[] | null;
  }[];
  /**
   * For an agent: its id, its fixed role (null: none), and the roles its writes may be signed
   * with by passing `role` (D69); empty means any role of the person's.
   */
  agent?: {
    agent_id: string;
    profile: AgentProfileRef | null;
    roles: AgentProfileRef[];
  };
  /**
   * For an agent (D44, D64): the identity its app is bound to (null: none), and the identities it
   * may work under. Identities are stored as hats. Under a bound identity that is the bound one
   * only; otherwise every identity of the brains the person owns, so the agent can pick the one
   * that fits the session, or ask.
   */
  identity?: HatRef | null;
  identities?: (HatRef & { description: string })[];
  /**
   * For an agent (D55, D57): the identity and agent menu. Each identity with its Workers, plus the
   * Keepers (no identity), and the suggested pick. Show it at the start of a session; `role` loads
   * a pick.
   */
  menu?: AgentMenu;
}

async function hatsFor(db: Db, actor: Actor & { kind: "agent" }) {
  const rows = await db
    .select({
      id: hats.id,
      slug: hats.slug,
      name: hats.name,
      description: hats.description,
    })
    .from(hats)
    .innerJoin(members, eq(members.workspaceId, hats.workspaceId))
    .where(
      and(
        membershipFor(actor.on_behalf_of),
        insideMemberIdentity(members.identityIds, hats.id),
      ),
    )
    .orderBy(asc(hats.createdAt), asc(hats.slug));
  return actor.hat ? rows.filter((h) => h.id === actor.hat!.id) : rows;
}

export async function whoami(
  db: Db,
  actor: Actor,
  app?: AppSigning,
): Promise<Whoami> {
  const person = personOf(actor);
  const [row] = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, person));
  // Filtered by this person's membership only (hard rule 4).
  const rows = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      role: members.role,
      identity_ids: members.identityIds,
    })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(membershipFor(person))
    .orderBy(asc(workspaces.createdAt), asc(workspaces.id));
  // A token outliving its user names nobody: an error, not an empty identity.
  if (!row) throw new Error("No such user.");
  const result: Whoami = {
    email: row.email,
    user_id: person,
    workspaces: rows,
  };
  if (actor.kind === "agent") {
    const roles = app?.roles ?? (actor.profile ? [actor.profile] : []);
    result.agent = {
      agent_id: actor.agent_id,
      profile: actor.profile ?? null,
      roles,
    };
    result.identity = actor.hat ?? null;
    result.identities = await hatsFor(db, actor);
    result.menu = await agentMenu(
      db,
      actor,
      roles.map((r) => r.slug),
    );
  }
  return result;
}

export function registerWhoami(
  server: McpServer,
  db: Db,
  actor: Actor,
  app?: AppSigning,
): void {
  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description:
        "Connection check: returns the email of the person this connection acts for and " +
        "the sky-brain workspace this connection can access, with their role, and the agent profile " +
        "(role) the person bound this app to, or null for the Guest agent, and `agent.roles`: the " +
        "roles this app may sign its writes with by passing `role` (empty: any); and the person's " +
        "identities (Parent, Husband, Engineer...) with the identity this app is bound to, if any; " +
        "and `menu`: each identity " +
        "with its Workers plus the Keepers, to offer the person at the start of a session " +
        "(recipe pick-role). Takes no arguments.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const result = await whoami(db, actor, app);
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: { ...result },
      };
    },
  );
}
