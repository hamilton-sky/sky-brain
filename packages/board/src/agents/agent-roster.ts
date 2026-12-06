import { inSelectedProfileWorkspace } from "./profiles.ts";
import { membershipFor } from "@sky-brain/kernel/scope/selected-workspace";
// Keepers and Workers (D53 to D55, D57): a Worker's hat, what an agent is doing now, its skills,
// the hat and agent menu, and one role's instructions. Every query is filtered by the owning
// person: a profile belongs to a person, and tasks and entries are read only from brains the
// person is a member of (hard rule 4).
import type { Actor } from "@sky-brain/shared/actor";
import type { AgentActivity, AgentMenu } from "@sky-brain/shared/agents";
import { templateOf } from "@sky-brain/shared/agent-templates";
import {
  and,
  asc,
  desc,
  eq,
  like,
  max,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import {
  agentProfiles,
  entries,
  hats,
  members,
  memories,
  projects,
  tasks,
} from "@sky-brain/db/schema";
import {
  entryInScope,
  entryTrustVisible,
  memberOfEntryWorkspace,
} from "@sky-brain/memory/entry-visibility";
import { personOf } from "@sky-brain/kernel/actor/keys";
import { insideMemberIdentity } from "@sky-brain/kernel/scope/member-identity";

/**
 * The hats a person can access, oldest first, optionally narrowed (by id or slug). Hard rule 4:
 * never another person's hat. Identity-scoped members see only their granted identities.
 */
export function hatsOwnedBy(db: DbOrTx, person: string, narrow?: SQL) {
  return db
    .select({ id: hats.id, slug: hats.slug, name: hats.name })
    .from(hats)
    .innerJoin(members, eq(members.workspaceId, hats.workspaceId))
    .where(
      and(
        membershipFor(person),
        insideMemberIdentity(members.identityIds, hats.id),
        narrow,
      ),
    )
    .orderBy(asc(hats.createdAt), asc(hats.slug));
}

/** A hat of a brain the person owns, or undefined. */
export async function ownedHat(
  db: DbOrTx,
  person: string,
  hatId: string,
): Promise<{ id: string; slug: string; name: string } | undefined> {
  const [hat] = await hatsOwnedBy(db, person, eq(hats.id, hatId)).limit(1);
  return hat;
}

export type SetHatResult = "set" | "no_profile" | "no_hat" | "keeper";

/** Put one of the person's Workers under a hat of their own brain, or under none. */
export async function setProfileHat(
  db: DbOrTx,
  person: string,
  profileId: string,
  hatId: string | null,
): Promise<SetHatResult> {
  const [profile] = await db
    .select({ kind: agentProfiles.kind })
    .from(agentProfiles)
    .where(
      and(eq(agentProfiles.id, profileId), eq(agentProfiles.userId, person)),
    );
  if (!profile) return "no_profile";
  if (hatId !== null) {
    if (profile.kind === "steward") return "keeper";
    if (!(await ownedHat(db, person, hatId))) return "no_hat";
  }
  await db
    .update(agentProfiles)
    .set({ hatId })
    .where(
      and(eq(agentProfiles.id, profileId), eq(agentProfiles.userId, person)),
    );
  return "set";
}

/** Agent ids end in `/<slug>` (D26): `mcp/claude.ai/librarian`. */
const bySlug = (slug: string) => `%/${slug}`;

/** The approved procedural entries tagged for this profile slug, in the person's brains. */
async function skillsOf(
  db: DbOrTx,
  actor: Actor,
  slug: string,
  limit = 20,
): Promise<{ id: string; title: string; summary: string }[]> {
  return db
    .select({ id: entries.id, title: entries.title, summary: entries.summary })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        entryInScope(actor),
        eq(entries.trust, "approved"),
        eq(entries.memoryType, "procedural"),
        eq(entries.forAgent, slug),
      ),
    )
    .orderBy(desc(entries.seq))
    .limit(limit);
}

/** Undefined when the person has no such profile. */
export async function profileActivity(
  db: DbOrTx,
  person: string,
  profileId: string,
): Promise<AgentActivity | undefined> {
  const [profile] = await db
    .select({ slug: agentProfiles.slug })
    .from(agentProfiles)
    .where(
      and(eq(agentProfiles.id, profileId), eq(agentProfiles.userId, person)),
    );
  if (!profile) return undefined;
  const member = (workspaceId: AnyColumn) =>
    and(eq(members.workspaceId, workspaceId), membershipFor(person));

  const doing = await db
    .select({
      task_id: tasks.id,
      title: tasks.title,
      goal_id: tasks.goalId,
      since: tasks.updatedAt,
    })
    .from(tasks)
    .innerJoin(members, member(tasks.workspaceId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(tasks.status, "in_progress"),
        eq(tasks.holderPerson, person),
        like(tasks.holderActor, bySlug(profile.slug)),
        insideMemberIdentity(members.identityIds, projects.hatId),
      ),
    )
    .orderBy(desc(tasks.updatedAt))
    .limit(5);

  const actor: Actor = { kind: "human", user_id: person };
  const written = await writesBy(db, actor, profile.slug);

  const last = [written.last, ...doing.map((d) => d.since)]
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  return {
    doing: doing.map((d) => ({ ...d, since: d.since.toISOString() })),
    waiting: written.waiting,
    skills: await skillsOf(db, actor, profile.slug),
    last_at: last ? last.toISOString() : null,
  };
}

/**
 * The identity and agent menu (D55, D57, D64): each identity (hat) of the brains the person owns
 * with its Workers, the Keepers (no identity) and Workers under none. A bound app sees only its own
 * role and identity.
 */
export async function agentMenu(
  db: DbOrTx,
  actor: Actor & { kind: "agent" },
  /** The roles the app may act as (D69); empty: all of the person's. */
  allowed: readonly string[] = actor.profile ? [actor.profile.slug] : [],
): Promise<AgentMenu> {
  const person = actor.on_behalf_of;
  const profiles = await db
    .select({
      slug: agentProfiles.slug,
      display_name: agentProfiles.displayName,
      kind: agentProfiles.kind,
      hat_id: agentProfiles.hatId,
    })
    .from(agentProfiles)
    .where(
      and(
        eq(agentProfiles.userId, person),
        inSelectedProfileWorkspace(db, person),
      ),
    )
    .orderBy(asc(agentProfiles.createdAt), asc(agentProfiles.slug));
  const owned = await hatsOwnedBy(db, person);
  const pick = (p: (typeof profiles)[number]) => ({
    slug: p.slug,
    display_name: p.display_name,
  });
  const bound = actor.profile?.slug;
  const mine = (p: (typeof profiles)[number]) =>
    allowed.length === 0 || allowed.includes(p.slug);
  const hatsShown = actor.hat
    ? owned.filter((h) => h.id === actor.hat!.id)
    : owned;
  return {
    identities: hatsShown.map((hat) => ({
      identity: hat,
      workers: profiles
        .filter((p) => p.kind === "worker" && p.hat_id === hat.id && mine(p))
        .map(pick),
    })),
    keepers: profiles.filter((p) => p.kind === "steward" && mine(p)).map(pick),
    no_identity: profiles
      .filter((p) => p.kind === "worker" && p.hat_id === null && mine(p))
      .map(pick),
    suggested: bound ?? null,
  };
}

export interface RoleCard {
  slug: string;
  display_name: string;
  kind: "worker" | "steward";
  /** The Worker's identity (stored as its hat). */
  identity: { id: string; slug: string; name: string } | null;
  template: string | null;
  job: string | null;
  recipe: string | null;
  instructions: string[];
  skills: { id: string; title: string; summary: string }[];
  /** When this role last wrote an entry in the person's brains: a Keeper's cursor (D76). */
  last_write_at: string | null;
}

/** One of the person's profiles as a role to load: instructions, identity and skills. */
export async function roleCard(
  db: DbOrTx,
  actor: Actor,
  slug: string,
): Promise<RoleCard | undefined> {
  const person = personOf(actor);
  const [row] = await db
    .select({
      slug: agentProfiles.slug,
      display_name: agentProfiles.displayName,
      kind: agentProfiles.kind,
      template: agentProfiles.template,
      hat_id: agentProfiles.hatId,
    })
    .from(agentProfiles)
    .where(
      and(
        eq(agentProfiles.userId, person),
        inSelectedProfileWorkspace(db, person),
        eq(agentProfiles.slug, slug),
      ),
    );
  if (!row) return undefined;
  const template = templateOf(row.template ?? row.slug);
  const hat = row.hat_id ? await ownedHat(db, person, row.hat_id) : undefined;
  return {
    slug: row.slug,
    display_name: row.display_name,
    kind: row.kind,
    identity: hat ?? null,
    template: row.template,
    job: template?.job ?? null,
    recipe: template?.recipe ?? null,
    instructions: template?.instructions ?? [],
    skills: await skillsOf(db, actor, row.slug),
    last_write_at: await lastWriteBy(db, actor, row.slug),
  };
}

/** The role's pending writes and most recent capture in the person's accessible memories. */
async function writesBy(db: DbOrTx, actor: Actor, slug: string) {
  const [row] = await db
    .select({
      waiting: sql<number>`count(*) filter (where ${entries.trust} = 'proposed')`,
      last: max(entries.createdAt),
    })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        entryInScope(actor),
        entryTrustVisible(actor),
        eq(entries.onBehalfOf, personOf(actor)),
        eq(entries.authorKind, "agent"),
        like(entries.author, bySlug(slug)),
      ),
    );

  return { waiting: Number(row?.waiting ?? 0), last: row?.last ?? null };
}

/** The newest entry this role signed for the person (`.../<slug>`), as ISO, or null. */
async function lastWriteBy(
  db: DbOrTx,
  actor: Actor,
  slug: string,
): Promise<string | null> {
  const { last } = await writesBy(db, actor, slug);
  return last ? new Date(last).toISOString() : null;
}
