import { membershipFor } from "@sky-brain/kernel/scope/selected-workspace";
// Project use cases behind `/api/v1/projects` and the project tools: list the projects of the
// caller's workspaces (an agent under an identity: only that identity's and shared ones, D80), and
// create or rename one. People and their agents may (D45); a rename keeps
// the slug, which links and devices may use. Check order (after the router's rate limit and
// request shape): workspace membership (404); role (403); a taken slug (409).
import { assertCanWrite } from "@sky-brain/kernel/policy/policy";
import {
  slugify,
  type Project,
  type ProjectCreateRequest,
  type ProjectRenameRequest,
} from "@sky-brain/shared/projects";
import { and, asc, eq } from "drizzle-orm";
import { auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { members, projects } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { insideWall } from "@sky-brain/kernel/scope/identity-wall";
import { insideMemberIdentity } from "@sky-brain/kernel/scope/member-identity";
import { identityForNewProject } from "./project-identity.ts";
import { findWritableProject, toWireProject } from "./project-rows.ts";

/** Every project in the workspaces the caller's person belongs to, optionally one workspace only. */
export async function listProjects(
  db: DbOrTx,
  ctx: CallContext,
  workspaceId?: string,
): Promise<{ projects: Project[] }> {
  const person = personOf(ctx.actor);
  const rows = await db
    .select({ project: projects })
    .from(projects)
    .innerJoin(
      members,
      and(eq(members.workspaceId, projects.workspaceId), membershipFor(person)),
    )
    .where(
      and(
        workspaceId === undefined
          ? undefined
          : eq(projects.workspaceId, workspaceId),
        insideWall(ctx.actor, projects.hatId),
        insideMemberIdentity(members.identityIds, projects.hatId),
      ),
    )
    .orderBy(asc(projects.createdAt), asc(projects.id));
  return { projects: rows.map((r) => toWireProject(r.project)) };
}

export async function createProject(
  db: Db,
  ctx: CallContext,
  body: ProjectCreateRequest,
): Promise<{ project: Project }> {
  const { actor } = ctx;
  const scope = await resolveScope(db, actor, {
    workspace_id: body.workspace_id,
  });
  assertCanWrite(scope.role);
  const hatId = await identityForNewProject(db, actor, scope.workspaceId, body);
  const slug = body.slug ?? slugify(body.name);
  const row = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(projects)
      .values({ workspaceId: scope.workspaceId, slug, name: body.name, hatId })
      .onConflictDoNothing()
      .returning();
    if (!created) {
      throw new HttpError(
        409,
        "slug_taken",
        "A project with that slug already exists in this workspace.",
        { field: "slug" },
      );
    }
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId: scope.workspaceId,
      actor: who.actor,
      action: "project.create",
      targetId: created.id,
      details: { ...who.details, identity: hatId },
    });
    return created;
  });
  return { project: toWireProject(row) };
}

export async function renameProject(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
  body: ProjectRenameRequest,
): Promise<{ project: Project }> {
  const { actor } = ctx;
  const found = await findWritableProject(db, actor, rawId);
  const row = await db.transaction(async (tx) => {
    const [renamed] = await tx
      .update(projects)
      .set({ name: body.name })
      .where(eq(projects.id, found.id))
      .returning();
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId: found.workspaceId,
      actor: who.actor,
      action: "project.rename",
      targetId: found.id,
      details: { ...who.details, from: found.name, to: body.name },
    });
    return renamed!;
  });
  return { project: toWireProject(row) };
}
