import {
  membershipFor,
  selectedWorkspace,
} from "@sky-brain/kernel/scope/selected-workspace";
import { insideMemberIdentity } from "@sky-brain/kernel/scope/member-identity";
import { HttpError } from "@sky-brain/kernel/http/http-error";
// Agent profiles and bindings (D25 part 1): the queries, each filtered by the owning person
// (hard rule 4 holds per person here, because a profile belongs to a person, not a workspace).
import type { AgentProfileRef } from "@sky-brain/shared/actor";
import type {
  AgentProfile,
  AgentProfileCreateRequest,
  ConnectedApp,
} from "@sky-brain/shared/agents";
import type { Actor } from "@sky-brain/shared/actor";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import {
  agentBindings,
  agentProfiles,
  hats,
  members,
  hatBindings,
  oauthClient,
  oauthConsent,
} from "@sky-brain/db/schema";

type ProfileRow = typeof agentProfiles.$inferSelect;

function toWire(row: ProfileRow): AgentProfile {
  return {
    id: row.id,
    slug: row.slug,
    display_name: row.displayName,
    kind: row.kind,
    hat_id: row.hatId,
    template: row.template,
    created_at: row.createdAt.toISOString(),
  };
}

export async function listProfiles(
  db: DbOrTx,
  person: string,
): Promise<AgentProfile[]> {
  const rows = await db
    .select()
    .from(agentProfiles)
    .where(eq(agentProfiles.userId, person))
    .orderBy(asc(agentProfiles.createdAt), asc(agentProfiles.slug));
  return rows.map(toWire);
}

/** Undefined when the person already has a profile with that slug. */
export async function createProfile(
  db: DbOrTx,
  person: string,
  request: AgentProfileCreateRequest,
): Promise<AgentProfile | undefined> {
  const [row] = await db
    .insert(agentProfiles)
    .values({
      userId: person,
      slug: request.slug,
      displayName: request.display_name,
      kind: request.kind,
      template: request.template ?? null,
      hatId: request.hat_id ?? null,
    })
    .onConflictDoNothing()
    .returning();
  return row ? toWire(row) : undefined;
}

/** False when the person has no such profile. Its bindings go with it (cascade). */
export async function deleteProfile(
  db: DbOrTx,
  person: string,
  profileId: string,
): Promise<boolean> {
  const rows = await db
    .delete(agentProfiles)
    .where(
      and(eq(agentProfiles.id, profileId), eq(agentProfiles.userId, person)),
    )
    .returning({ id: agentProfiles.id });
  return rows.length > 0;
}

/** The apps the person allowed on the consent page, with the roles each acts as (D69). */
export async function listConnectedApps(
  db: DbOrTx,
  person: string,
): Promise<ConnectedApp[]> {
  const rows = await db
    .selectDistinct({
      clientId: oauthConsent.clientId,
      name: oauthClient.name,
      hatId: hatBindings.hatId,
    })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .leftJoin(
      hatBindings,
      and(
        eq(hatBindings.userId, person),
        eq(hatBindings.clientId, oauthConsent.clientId),
      ),
    )
    .where(eq(oauthConsent.userId, person))
    .orderBy(asc(oauthConsent.clientId));
  const roles = await db
    .select({
      clientId: agentBindings.clientId,
      profileId: agentBindings.profileId,
    })
    .from(agentBindings)
    .innerJoin(agentProfiles, eq(agentProfiles.id, agentBindings.profileId))
    .where(eq(agentBindings.userId, person))
    .orderBy(asc(agentProfiles.createdAt), asc(agentProfiles.slug));
  return rows.map((r) => {
    const ids = roles
      .filter((b) => b.clientId === r.clientId)
      .map((b) => b.profileId);
    return {
      client_id: r.clientId,
      name: r.name,
      profile_id: ids.length === 1 ? ids[0]! : null,
      profile_ids: ids,
      hat_id: r.hatId,
    };
  });
}

/** Whether the person allowed this app on the consent page: only then may they bind it. */
export async function hasConsented(
  db: DbOrTx,
  person: string,
  clientId: string,
): Promise<boolean> {
  const [consent] = await db
    .select({ id: oauthConsent.id })
    .from(oauthConsent)
    .where(
      and(eq(oauthConsent.userId, person), eq(oauthConsent.clientId, clientId)),
    )
    .limit(1);
  return consent !== undefined;
}

export type BindResult = "bound" | "unbound" | "no_app" | "no_profile";

/**
 * Set the roles an app the person consented to may act as (D69): one is a fixed role, several
 * are the roles it may sign its writes with, none is back to the Guest agent. Every role must be
 * the person's own; the composite foreign key refuses another person's profile too.
 */
export async function setAppRoles(
  db: DbOrTx,
  person: string,
  clientId: string,
  profileIds: readonly string[],
): Promise<BindResult> {
  if (!(await hasConsented(db, person, clientId))) return "no_app";
  const wanted = [...new Set(profileIds)];
  if (wanted.length > 0) {
    const own = await db
      .select({ id: agentProfiles.id })
      .from(agentProfiles)
      .where(
        and(
          inArray(agentProfiles.id, wanted),
          eq(agentProfiles.userId, person),
        ),
      );
    if (own.length !== wanted.length) return "no_profile";
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(agentBindings)
      .where(
        and(
          eq(agentBindings.userId, person),
          eq(agentBindings.clientId, clientId),
        ),
      );
    if (wanted.length > 0) {
      await tx
        .insert(agentBindings)
        .values(
          wanted.map((profileId) => ({ userId: person, clientId, profileId })),
        );
    }
  });
  return wanted.length > 0 ? "bound" : "unbound";
}

/** Bind an app to one role, or (`null`) back to the Guest agent. */
export function bindApp(
  db: DbOrTx,
  person: string,
  clientId: string,
  profileId: string | null,
): Promise<BindResult> {
  return setAppRoles(db, person, clientId, profileId ? [profileId] : []);
}

/** Account-wide roles have no hat. An identity-bound role must be visible in this brain. */
export function inSelectedProfileWorkspace(db: DbOrTx, person: string) {
  if (!selectedWorkspace()) return undefined;
  const visible = db
    .select({ id: hats.id })
    .from(hats)
    .innerJoin(members, eq(members.workspaceId, hats.workspaceId))
    .where(
      and(
        membershipFor(person),
        insideMemberIdentity(members.identityIds, hats.id),
      ),
    );
  return or(isNull(agentProfiles.hatId), inArray(agentProfiles.hatId, visible));
}

/** Every role the person allowed this app (D69), oldest first; empty for the Guest agent. */
export async function appRoles(
  db: DbOrTx,
  person: string,
  clientId: string,
): Promise<AgentProfileRef[]> {
  const roles = await db
    .select({
      id: agentProfiles.id,
      slug: agentProfiles.slug,
      display_name: agentProfiles.displayName,
    })
    .from(agentBindings)
    .innerJoin(
      agentProfiles,
      and(
        eq(agentProfiles.id, agentBindings.profileId),
        eq(agentProfiles.userId, agentBindings.userId),
      ),
    )
    .where(
      and(
        eq(agentBindings.userId, person),
        eq(agentBindings.clientId, clientId),
        inSelectedProfileWorkspace(db, person),
      ),
    )
    .orderBy(asc(agentProfiles.createdAt), asc(agentProfiles.slug));
  if (selectedWorkspace() && !roles.length) {
    const [bound] = await db
      .select({ id: agentBindings.profileId })
      .from(agentBindings)
      .where(
        and(
          eq(agentBindings.userId, person),
          eq(agentBindings.clientId, clientId),
        ),
      )
      .limit(1);
    if (bound)
      throw new HttpError(
        403,
        "forbidden",
        "The connected roles are unavailable in this brain.",
      );
  }
  return roles;
}

/**
 * The agent as its profile: `agent_id` becomes `<client agent id>/<slug>`, so audit rows, task
 * events, claims and entry authors all name the role without a schema change. A human, or an
 * agent with no profile, is returned as it is.
 */
export function withProfile(
  actor: Actor,
  profile: AgentProfileRef | undefined,
): Actor {
  if (actor.kind !== "agent" || !profile) return actor;
  return { ...actor, agent_id: `${actor.agent_id}/${profile.slug}`, profile };
}
