// Project use cases behind `/api/v1/projects` and the project tools: list the projects of the
// caller's workspaces, and create or rename one. People and their agents may (D45); a rename keeps
// the slug, which links and devices may use. Check order (after the router's rate limit and
// request shape): workspace membership (404); role (403); a taken slug (409).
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
import { IdSchema } from "@sky-brain/shared/scope";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";

type ProjectRow = typeof projects.$inferSelect;

function toWireProject(row: ProjectRow): Project {
  return {
    id: row.id,
    workspace_id: row.workspaceId,
    slug: row.slug,
    name: row.name,
    created_at: row.createdAt.toISOString(),
  };
}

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
      and(
        eq(members.workspaceId, projects.workspaceId),
        eq(members.userId, person),
      ),
    )
    .where(
      workspaceId === undefined
        ? undefined
        : eq(projects.workspaceId, workspaceId),
    )
    .orderBy(asc(projects.createdAt), asc(projects.id));
  return { projects: rows.map((r) => toWireProject(r.project)) };
}

const assertWriterRole = (role: string) => {
  if (role !== "owner" && role !== "editor") {
    throw new HttpError(403, "role_cannot_write", "A viewer cannot write.");
  }
};

export async function createProject(
  db: Db,
  ctx: CallContext,
  body: ProjectCreateRequest,
): Promise<{ project: Project }> {
  const { actor } = ctx;
  const scope = await resolveScope(db, actor, {
    workspace_id: body.workspace_id,
  });
  assertWriterRole(scope.role);
  const slug = body.slug ?? slugify(body.name);
  const row = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(projects)
      .values({ workspaceId: scope.workspaceId, slug, name: body.name })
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
      details: { ...who.details },
    });
    return created;
  });
  return { project: toWireProject(row) };
}

/** `rawId` is the path id as sent: one that is not a uuid is a 404 like an unknown one. */
export async function renameProject(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
  body: ProjectRenameRequest,
): Promise<{ project: Project }> {
  const { actor } = ctx;
  const id = IdSchema.safeParse(rawId);
  const notFound = () => new HttpError(404, "not_found", "No such project.");
  if (!id.success) throw notFound();
  const [found] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, id.data));
  if (!found) throw notFound();
  // Membership is checked on the project's own workspace: another workspace is a 404.
  const scope = await resolveScope(db, actor, {
    workspace_id: found.workspaceId,
  });
  assertWriterRole(scope.role);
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
