// Workspace invitation management for owners and verified recipients.
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import { personFor } from "@sky-brain/kernel/policy/policy";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db } from "@sky-brain/db/client";
import { hats, invites, members, user, workspaces } from "@sky-brain/db/schema";
import type {
  InviteCreateRequest,
  ReceivedWorkspaceInvite,
  WorkspaceInvite,
  WorkspaceMember,
} from "@sky-brain/shared/invites";
import { IdSchema } from "@sky-brain/shared/scope";

type InviteRow = typeof invites.$inferSelect;

function wire(row: InviteRow): WorkspaceInvite {
  return {
    id: row.id,
    workspace_id: row.workspaceId,
    email: row.email,
    role: row.role as "editor" | "viewer",
    identity_ids: row.identityIds,
    created_at: row.createdAt.toISOString(),
    email_sent_at: row.emailSentAt?.toISOString() ?? null,
  };
}

async function ownerWorkspace(
  db: Db,
  ctx: CallContext,
  workspaceId: string,
): Promise<string> {
  const actor = personFor(ctx.actor, "invite");
  const scope = await resolveScope(db, actor, { workspace_id: workspaceId });
  if (scope.role !== "owner") {
    throw new HttpError(
      403,
      "owner_only",
      "Only a workspace owner can manage the team.",
    );
  }
  return personOf(actor);
}

type IdentityScope = { workspaceId: string; identityIds: string[] | null };

async function identityNamesFor(db: Db, scopes: IdentityScope[]) {
  const ids = [...new Set(scopes.flatMap((scope) => scope.identityIds ?? []))];
  const identities = ids.length
    ? await db
        .select({ id: hats.id, workspaceId: hats.workspaceId, name: hats.name })
        .from(hats)
        .where(inArray(hats.id, ids))
    : [];
  const byId = new Map(identities.map((identity) => [identity.id, identity]));
  return ({ workspaceId, identityIds }: IdentityScope) =>
    identityIds?.flatMap((id) => {
      const identity = byId.get(id);
      return identity?.workspaceId === workspaceId ? [identity.name] : [];
    }) ?? null;
}

export async function listWorkspaceMembers(
  db: Db,
  ctx: CallContext,
  workspaceId: string,
): Promise<{ members: WorkspaceMember[] }> {
  await ownerWorkspace(db, ctx, workspaceId);
  const rows = await db
    .select({
      user_id: members.userId,
      name: user.name,
      email: user.email,
      role: members.role,
      workspaceId: members.workspaceId,
      identityIds: members.identityIds,
    })
    .from(members)
    .leftJoin(user, eq(user.id, members.userId))
    .where(eq(members.workspaceId, workspaceId))
    .orderBy(
      sql`lower(coalesce(${user.name}, ${user.email}, ${members.userId}))`,
      members.userId,
    );

  const identityNames = await identityNamesFor(db, rows);
  return {
    members: rows.map(
      ({ user_id, name, email, role, workspaceId, identityIds }) => ({
        user_id,
        name,
        email,
        role,
        identity_names: identityNames({ workspaceId, identityIds }),
      }),
    ),
  };
}

export async function listInvites(
  db: Db,
  ctx: CallContext,
  workspaceId: string,
): Promise<{ invites: WorkspaceInvite[] }> {
  await ownerWorkspace(db, ctx, workspaceId);
  const rows = await db
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.workspaceId, workspaceId),
        isNull(invites.acceptedAt),
        isNull(invites.revokedAt),
      ),
    )
    .orderBy(invites.createdAt);
  return { invites: rows.map(wire) };
}

export async function createInvite(
  db: Db,
  ctx: CallContext,
  body: InviteCreateRequest,
  now: Date,
): Promise<{
  invite: WorkspaceInvite;
  workspaceName: string;
  identityNames: string[] | null;
}> {
  const inviter = await ownerWorkspace(db, ctx, body.workspace_id);
  const [workspace] = await db
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, body.workspace_id));
  if (!workspace) throw new HttpError(404, "not_found", "No such workspace.");
  const identityIds = body.identity_ids ?? null;
  let identityNames: string[] | null = null;
  if (identityIds) {
    const found = await db
      .select({ id: hats.id, name: hats.name })
      .from(hats)
      .where(
        and(
          eq(hats.workspaceId, body.workspace_id),
          inArray(hats.id, identityIds),
        ),
      );
    if (found.length !== identityIds.length) {
      throw new HttpError(
        404,
        "no_such_identity",
        "One or more identities do not belong to this workspace.",
      );
    }
    identityNames = found.map((identity) => identity.name);
  }
  const row = await db.transaction(async (tx) => {
    // Serialize duplicate invites for the same workspace and address.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${"invite:" + body.workspace_id + ":" + body.email}))`,
    );
    const [existingMember] = await tx
      .select({ userId: user.id })
      .from(user)
      .innerJoin(members, eq(members.userId, user.id))
      .where(
        and(
          eq(members.workspaceId, body.workspace_id),
          sql`lower(${user.email}) = ${body.email}`,
        ),
      )
      .limit(1);
    if (existingMember) {
      throw new HttpError(
        409,
        "already_member",
        "That person is already a workspace member.",
      );
    }

    const [previous] = await tx
      .select()
      .from(invites)
      .where(
        and(
          eq(invites.workspaceId, body.workspace_id),
          sql`lower(${invites.email}) = ${body.email}`,
        ),
      )
      .limit(1);
    if (
      previous &&
      previous.acceptedAt === null &&
      previous.revokedAt === null
    ) {
      throw new HttpError(
        409,
        "invite_pending",
        "An invitation for that email is already pending.",
      );
    }

    const [created] = previous
      ? await tx
          .update(invites)
          .set({
            // Reissuing creates a new ID so a stale acceptance cannot accept changed terms.
            id: randomUUID(),
            email: body.email,
            role: body.role,
            identityIds,
            invitedBy: inviter,
            createdAt: now,
            acceptedAt: null,
            revokedAt: null,
            emailSentAt: null,
          })
          .where(eq(invites.id, previous.id))
          .returning()
      : await tx
          .insert(invites)
          .values({
            workspaceId: body.workspace_id,
            email: body.email,
            role: body.role,
            identityIds,
            invitedBy: inviter,
            createdAt: now,
          })
          .returning();
    const who = auditActor(ctx.actor);
    await writeAudit(tx, {
      workspaceId: body.workspace_id,
      actor: who.actor,
      action: "invite.create",
      targetId: created!.id,
      details: { ...who.details, role: body.role, identity_ids: identityIds },
    });
    return created!;
  });
  return { invite: wire(row), workspaceName: workspace.name, identityNames };
}

/** A pending invitation and its workspace name, visible only to that workspace's owner. */
export async function pendingInviteForOwner(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
): Promise<{
  row: InviteRow;
  workspaceName: string;
  identityNames: string[] | null;
}> {
  const parsed = IdSchema.safeParse(rawId);
  if (!parsed.success)
    throw new HttpError(404, "not_found", "No such invitation.");
  personFor(ctx.actor, "invite");
  const [result] = await db
    .select({ invite: invites, workspaceName: workspaces.name })
    .from(invites)
    .innerJoin(workspaces, eq(workspaces.id, invites.workspaceId))
    .where(eq(invites.id, parsed.data));
  if (!result) throw new HttpError(404, "not_found", "No such invitation.");
  await ownerWorkspace(db, ctx, result.invite.workspaceId);
  if (result.invite.acceptedAt || result.invite.revokedAt) {
    throw new HttpError(
      409,
      "invite_not_pending",
      "This invitation is no longer pending.",
    );
  }
  const identityNames = result.invite.identityIds
    ? await db
        .select({ name: hats.name })
        .from(hats)
        .where(
          and(
            eq(hats.workspaceId, result.invite.workspaceId),
            inArray(hats.id, result.invite.identityIds),
          ),
        )
        .then((rows) => rows.map((identity) => identity.name))
    : null;
  return {
    row: result.invite,
    workspaceName: result.workspaceName,
    identityNames,
  };
}

/** Records successful delivery; a failed send leaves this unset so the owner can retry. */
export async function recordInviteEmailSent(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
  now: Date,
): Promise<{ invite: WorkspaceInvite }> {
  const { row: found } = await pendingInviteForOwner(db, ctx, rawId);
  return db.transaction(async (tx) => {
    const [sent] = await tx
      .update(invites)
      .set({ emailSentAt: now })
      .where(
        and(
          eq(invites.id, found.id),
          isNull(invites.acceptedAt),
          isNull(invites.revokedAt),
        ),
      )
      .returning();
    if (!sent) {
      throw new HttpError(
        409,
        "invite_not_pending",
        "This invitation is no longer pending.",
      );
    }
    const who = auditActor(ctx.actor);
    await writeAudit(tx, {
      workspaceId: found.workspaceId,
      actor: who.actor,
      action: "invite.email_sent",
      targetId: found.id,
      details: { ...who.details },
    });
    return { invite: wire(sent) };
  });
}

export async function revokeInvite(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
  now: Date,
): Promise<{ invite: WorkspaceInvite; state: "accepted" | "cancelled" }> {
  const parsed = IdSchema.safeParse(rawId);
  if (!parsed.success)
    throw new HttpError(404, "not_found", "No such invitation.");
  // Human-only check happens before looking up the id, so agents learn nothing about invites.
  personFor(ctx.actor, "invite");
  const [found] = await db
    .select()
    .from(invites)
    .where(eq(invites.id, parsed.data));
  if (!found) throw new HttpError(404, "not_found", "No such invitation.");
  await ownerWorkspace(db, ctx, found.workspaceId);
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(invites)
      .where(eq(invites.id, found.id))
      .for("update");
    if (!current) throw new HttpError(404, "not_found", "No such invitation.");
    if (current.acceptedAt || current.revokedAt) {
      return {
        invite: wire(current),
        state: current.acceptedAt ? "accepted" : "cancelled",
      };
    }
    const [revoked] = await tx
      .update(invites)
      .set({ revokedAt: now })
      .where(eq(invites.id, current.id))
      .returning();
    const who = auditActor(ctx.actor);
    await writeAudit(tx, {
      workspaceId: found.workspaceId,
      actor: who.actor,
      action: "invite.revoke",
      targetId: found.id,
      details: { ...who.details },
    });
    return { invite: wire(revoked!), state: "cancelled" };
  });
}

export async function listReceivedInvites(
  db: Db,
  ctx: CallContext,
): Promise<{ invites: ReceivedWorkspaceInvite[] }> {
  const recipient = personOf(personFor(ctx.actor, "invite"));
  const inviter = alias(user, "inviter");
  const rows = await db
    .select({
      invite: invites,
      workspaceName: workspaces.name,
      inviterName: inviter.name,
    })
    .from(invites)
    .innerJoin(
      user,
      and(
        eq(user.id, recipient),
        eq(user.emailVerified, true),
        sql`lower(${invites.email}) = lower(${user.email})`,
      ),
    )
    .innerJoin(workspaces, eq(workspaces.id, invites.workspaceId))
    .leftJoin(inviter, eq(inviter.id, invites.invitedBy))
    .where(and(isNull(invites.acceptedAt), isNull(invites.revokedAt)))
    .orderBy(invites.createdAt, invites.id);

  const identityNames = await identityNamesFor(
    db,
    rows.map(({ invite }) => invite),
  );
  return {
    invites: rows.map(({ invite, workspaceName, inviterName }) => ({
      ...wire(invite),
      workspace_name: workspaceName,
      inviter_name: inviterName,
      identity_names: identityNames(invite),
    })),
  };
}

export async function acceptReceivedInvite(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
  now: Date,
): Promise<{ workspace_id: string }> {
  const recipient = personOf(personFor(ctx.actor, "invite"));
  const parsed = IdSchema.safeParse(rawId);
  if (!parsed.success)
    throw new HttpError(404, "not_found", "No such invitation.");

  return db.transaction(async (tx) => {
    const [account] = await tx
      .select({ email: sql<string>`lower(${user.email})` })
      .from(user)
      .where(and(eq(user.id, recipient), eq(user.emailVerified, true)))
      .for("share");
    if (!account) throw new HttpError(404, "not_found", "No such invitation.");

    // Serialize accepting and revoking, including simultaneous accepts of the same invite.
    const [invite] = await tx
      .select()
      .from(invites)
      .where(
        and(
          eq(invites.id, parsed.data),
          sql`lower(${invites.email}) = ${account.email}`,
        ),
      )
      .for("update");
    if (!invite) throw new HttpError(404, "not_found", "No such invitation.");
    if (invite.revokedAt) {
      throw new HttpError(
        409,
        "invite_not_pending",
        "This invitation is no longer pending.",
      );
    }

    const result = { workspace_id: invite.workspaceId };
    if (invite.acceptedAt) {
      // A retry succeeds only while the caller still has the membership.
      const [existing] = await tx
        .select({ userId: members.userId })
        .from(members)
        .where(
          and(
            eq(members.workspaceId, invite.workspaceId),
            eq(members.userId, recipient),
          ),
        );
      if (existing) return result;
      throw new HttpError(
        409,
        "invite_not_pending",
        "This invitation is no longer pending.",
      );
    }

    await tx
      .insert(members)
      .values({
        workspaceId: invite.workspaceId,
        userId: recipient,
        role: invite.role,
        identityIds: invite.identityIds,
      })
      .onConflictDoNothing();
    await tx
      .update(invites)
      .set({ acceptedAt: now })
      .where(eq(invites.id, invite.id));
    const who = auditActor(ctx.actor);
    await writeAudit(tx, {
      workspaceId: invite.workspaceId,
      actor: who.actor,
      action: "invite.accept",
      targetId: invite.id,
      details: {
        ...who.details,
        role: invite.role,
        identity_ids: invite.identityIds,
      },
    });
    return result;
  });
}
