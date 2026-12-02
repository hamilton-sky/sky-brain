// Shared steps for the identity tests (D75, D80): sign a person in over MCP, and make an approved
// goal with one task, as the board's Approve would leave it.
import { eq, sql } from "drizzle-orm";
import { goals, members, tasks } from "@sky-brain/db/schema";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import type { Db } from "../testing/harness.ts";
import {
  CIMD_DOCUMENTS,
  decodeJwt,
  signInAndGetToken,
  toolResult,
} from "../mcp/test/flow.ts";

export type Tool = (
  name: string,
  args: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

/** A signed-in person over MCP: the server, their token's `tool`, their id and brain. */
export async function signedIn(db: Db, subjectId: string, email: string) {
  const server: AuthTestServer = await startAuthTestServer({
    db,
    cimdDocuments: CIMD_DOCUMENTS,
  });
  const { accessToken } = await signInAndGetToken(server, {
    account: { subjectId, email, firstName: "Test" },
  });
  const sub = decodeJwt(accessToken).sub as string;
  const [m] = await db
    .select({ ws: members.workspaceId })
    .from(members)
    .where(eq(members.userId, sub));
  const tool: Tool = (name, args) =>
    toolResult(server, accessToken, name, args);
  return { server, tool, sub, ws: m!.ws };
}

/** An approved goal with one task in `project`, proposed under `identity` (or none). */
export async function goalWithTask(
  db: Db,
  tool: Tool,
  sub: string,
  project: string,
  title: string,
  identity?: string,
) {
  const goal = (
    await tool("propose_goal", {
      project_id: project,
      title,
      body: "Done when it is done.",
      ...(identity ? { identity } : {}),
    })
  ).goal as { id: string; identity_id: string | null };
  const added = (
    await tool("add_tasks", {
      goal_id: goal.id,
      tasks: [
        { title: `${title} task`, body: "Do it.", files: [`${title}.md`] },
      ],
    })
  ).tasks as { id: string }[];
  await db
    .update(goals)
    .set({ status: "approved", approvedBy: sub, approvedAt: new Date() })
    .where(eq(goals.id, goal.id));
  await db
    .update(tasks)
    .set({ approvedHash: sql`${tasks.textHash}` })
    .where(eq(tasks.goalId, goal.id));
  return { goal, taskId: added[0]!.id };
}
