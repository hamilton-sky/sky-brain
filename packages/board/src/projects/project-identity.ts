// Which identity a project belongs to (D80). A person picks it when they make the project and may
// move it later; an agent's new project belongs to the identity it works under, and an agent never
// moves a project (that would take work out of another agent's sight).
import { personFor } from "@sky-brain/kernel/policy/policy";
import type { Actor } from "@sky-brain/shared/actor";
import type {
  Project,
  ProjectCreateRequest,
  ProjectIdentityRequest,
} from "@sky-brain/shared/projects";
import { and, eq } from "drizzle-orm";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { hats, projects } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { wallOf } from "@sky-brain/kernel/scope/identity-wall";
import { workspaceIdentityIds } from "@sky-brain/memory/memories";
import { findWritableProject, toWireProject } from "./project-rows.ts";

/** 404 unless the identity is one of this workspace's (hard rule 4). */
async function assertIdentityOf(
  db: DbOrTx,
  workspaceId: string,
  hatId: string,
): Promise<void> {
  const [hat] = await db
    .select({ id: hats.id })
    .from(hats)
    .where(and(eq(hats.id, hatId), eq(hats.workspaceId, workspaceId)));
  if (!hat) {
    throw new HttpError(404, "no_such_identity", "No such identity.", {
      field: "identity_id",
    });
  }
}

/**
 * The identity of a project about to be made: an agent's own (it may name no other, 403
 * `identity_bound`), else the one the person picked, checked to be of this workspace.
 */
export async function identityForNewProject(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  body: ProjectCreateRequest,
): Promise<string | null> {
  const asked = body.identity_id ?? null;
  if (actor.kind === "agent") {
    const own = wallOf(actor);
    if (asked !== null && asked !== own) {
      throw new HttpError(
        403,
        "identity_bound",
        "An agent's project belongs to the identity it works under.",
        { field: "identity_id" },
      );
    }
    return own;
  }
  if (asked !== null) await assertIdentityOf(db, workspaceId, asked);
  return asked;
}

/** Move a project to another identity or to none (people only). */
export async function setProjectIdentity(
  db: Db,
  ctx: CallContext,
  rawId: unknown,
  body: ProjectIdentityRequest,
): Promise<{ project: Project }> {
  const actor = personFor(ctx.actor, "project_identity");
  const found = await findWritableProject(db, actor, rawId);
  if (body.identity_id !== null) {
    await assertIdentityOf(db, found.workspaceId, body.identity_id);
  }
  const allowed = await workspaceIdentityIds(db, actor, found.workspaceId);
  if (
    allowed !== null &&
    (body.identity_id === null || !allowed.includes(body.identity_id))
  ) {
    throw new HttpError(
      404,
      "no_such_identity",
      "You cannot move a project outside the identity you were invited to.",
      { field: "identity_id" },
    );
  }
  const row = await db.transaction(async (tx) => {
    const [moved] = await tx
      .update(projects)
      .set({ hatId: body.identity_id })
      .where(eq(projects.id, found.id))
      .returning();
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId: found.workspaceId,
      actor: who.actor,
      action: "project.identity",
      targetId: found.id,
      details: { ...who.details, from: found.hatId, to: body.identity_id },
    });
    return moved!;
  });
  return { project: toWireProject(row) };
}
