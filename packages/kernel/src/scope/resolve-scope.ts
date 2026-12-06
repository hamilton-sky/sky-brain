import { membershipFor } from "../scope/selected-workspace.ts";
// Check order step 6 for a scope: derive the chain from the one id given and check membership
// in the same query. Unknown and not-a-member both answer 404, so existence is not revealed; so
// does a project behind the agent's identity wall (D80).
import type { Actor } from "@sky-brain/shared/actor";
import type { Role } from "@sky-brain/shared/enums";
import type { ScopeRef } from "@sky-brain/shared/scope";
import { and, eq, isNull } from "drizzle-orm";
import { personOf } from "../actor/keys.ts";
import type { DbOrTx } from "@sky-brain/db/client";
import { features, members, projects, workspaces } from "@sky-brain/db/schema";
import { HttpError } from "../http/http-error.ts";
import { behindWall } from "./identity-wall.ts";
import { insideMemberIdentity } from "./member-identity.ts";

export interface ResolvedScope {
  workspaceId: string;
  projectId: string | null;
  featureId: string | null;
  level: "workspace" | "project" | "feature";
  role: Role;
}

export async function resolveScope(
  db: DbOrTx,
  actor: Actor,
  ref: ScopeRef,
): Promise<ResolvedScope> {
  const person = personOf(actor);
  let found: ResolvedScope | undefined;
  if ("workspace_id" in ref) {
    const [row] = await db
      .select({ workspaceId: workspaces.id, role: members.role })
      .from(workspaces)
      .innerJoin(
        members,
        and(eq(members.workspaceId, workspaces.id), membershipFor(person)),
      )
      .where(
        and(eq(workspaces.id, ref.workspace_id), isNull(members.identityIds)),
      );
    if (row) {
      found = { ...row, projectId: null, featureId: null, level: "workspace" };
    }
  } else if ("project_id" in ref) {
    const [row] = await db
      .select({
        workspaceId: projects.workspaceId,
        projectId: projects.id,
        role: members.role,
        hatId: projects.hatId,
      })
      .from(projects)
      .innerJoin(
        members,
        and(
          eq(members.workspaceId, projects.workspaceId),
          membershipFor(person),
        ),
      )
      .where(
        and(
          eq(projects.id, ref.project_id),
          insideMemberIdentity(members.identityIds, projects.hatId),
        ),
      );
    if (row && !behindWall(actor, row.hatId)) {
      found = {
        workspaceId: row.workspaceId,
        projectId: row.projectId,
        role: row.role,
        featureId: null,
        level: "project",
      };
    }
  } else {
    const [row] = await db
      .select({
        workspaceId: projects.workspaceId,
        projectId: projects.id,
        featureId: features.id,
        role: members.role,
        hatId: projects.hatId,
      })
      .from(features)
      .innerJoin(projects, eq(projects.id, features.projectId))
      .innerJoin(
        members,
        and(
          eq(members.workspaceId, projects.workspaceId),
          membershipFor(person),
        ),
      )
      .where(
        and(
          eq(features.id, ref.feature_id),
          insideMemberIdentity(members.identityIds, projects.hatId),
        ),
      );
    if (row && !behindWall(actor, row.hatId)) {
      found = {
        workspaceId: row.workspaceId,
        projectId: row.projectId,
        featureId: row.featureId,
        role: row.role,
        level: "feature",
      };
    }
  }
  if (!found) throw new HttpError(404, "not_found", "No such scope.");
  return found;
}
