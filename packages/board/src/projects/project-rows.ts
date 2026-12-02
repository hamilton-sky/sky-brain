// A project row as the wire shows it, and the one lookup every project change starts with.
import { assertCanWrite } from "@sky-brain/kernel/policy/policy";
import type { Actor } from "@sky-brain/shared/actor";
import type { Project } from "@sky-brain/shared/projects";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { projects } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { behindWall } from "@sky-brain/kernel/scope/identity-wall";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { IdSchema } from "@sky-brain/shared/scope";

export type ProjectRow = typeof projects.$inferSelect;

export function toWireProject(row: ProjectRow): Project {
  return {
    id: row.id,
    workspace_id: row.workspaceId,
    slug: row.slug,
    name: row.name,
    identity_id: row.hatId,
    created_at: row.createdAt.toISOString(),
  };
}

/**
 * The project a writer changes. `rawId` is the path id as sent: one that is not a uuid, an unknown
 * one, another workspace's or one behind the agent's identity wall (D80) is a 404; a viewer 403.
 */
export async function findWritableProject(
  db: DbOrTx,
  actor: Actor,
  rawId: unknown,
): Promise<ProjectRow> {
  const id = IdSchema.safeParse(rawId);
  const notFound = () => new HttpError(404, "not_found", "No such project.");
  if (!id.success) throw notFound();
  const [found] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, id.data));
  if (!found || behindWall(actor, found.hatId)) throw notFound();
  // Membership is checked on the project's own workspace: another workspace is a 404.
  const scope = await resolveScope(db, actor, {
    workspace_id: found.workspaceId,
  });
  assertCanWrite(scope.role);
  return found;
}
