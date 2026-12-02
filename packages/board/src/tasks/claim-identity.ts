// The identity a task is claimed under (D75), checked against its goal's.
import type { Actor } from "@sky-brain/shared/actor";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, projects } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";

/**
 * The identity a claim works under (D75): an agent's own identity, else the goal's. An agent under
 * another identity than the goal's is refused (403 `identity_mismatch`): Work's tasks are done
 * as Work. An identity only narrows; an agent with none may take any goal's task.
 */
export async function identityForClaim(
  tx: DbOrTx,
  actor: Actor,
  goalId: string,
): Promise<string | null> {
  const [goal] = await tx
    .select({ hatId: goals.hatId, projectHat: projects.hatId })
    .from(goals)
    .innerJoin(projects, eq(projects.id, goals.projectId))
    .where(eq(goals.id, goalId));
  // A goal with no identity of its own works under its project's (D80).
  const goalHat = goal?.hatId ?? goal?.projectHat ?? null;
  const own = actor.kind === "agent" ? (actor.hat ?? null) : null;
  if (own && goalHat && own.id !== goalHat) {
    throw new HttpError(
      403,
      "identity_mismatch",
      `This goal belongs to another identity than ${own.name}; claim it under the goal's identity.`,
    );
  }
  return own?.id ?? goalHat;
}
