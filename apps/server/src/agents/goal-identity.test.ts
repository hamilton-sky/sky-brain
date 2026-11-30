// Goals and tasks record the identity they belong to (D75): a goal proposed under an identity
// keeps it; a task is claimed under the agent's identity, else the goal's; a claim under another
// identity than the goal's is refused. An identity narrows, never grants.
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { goals, members, tasks } from "@sky-brain/db/schema";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import {
  CIMD_DOCUMENTS,
  CLAUDE_AI_CLIENT,
  decodeJwt,
  mcpPost,
  rpcResult,
  signInAndGetToken,
} from "../mcp/test/flow.ts";
import { bindHat, createHat } from "./hats.ts";

let db: Db;
let server: AuthTestServer;
let token: string;
let sub: string;
let ws: string;
let workId: string;
let projectId: string;

async function tool(name: string, args: Record<string, unknown>) {
  const res = await mcpPost(server, token, "tools/call", {
    name,
    arguments: args,
  });
  const { result } = rpcResult(res);
  return result.isError
    ? { error: result.content?.[0]?.text ?? "" }
    : (result.structuredContent as Record<string, unknown>);
}

/** The person approves the goal and pins its tasks, as the board's Approve does. */
async function approve(goalId: string) {
  await db
    .update(goals)
    .set({ status: "approved", approvedBy: sub, approvedAt: new Date() })
    .where(eq(goals.id, goalId));
  await db
    .update(tasks)
    .set({ approvedHash: sql`${tasks.textHash}` })
    .where(eq(tasks.goalId, goalId));
}

/** A goal proposed under `identity` (or none), with one task, approved. */
async function goalWithTask(title: string, identity?: string) {
  const goal = (
    await tool("propose_goal", {
      project_id: projectId,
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
  await approve(goal.id);
  return { goal, taskId: added[0]!.id };
}

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({ db, cimdDocuments: CIMD_DOCUMENTS });
  const { accessToken } = await signInAndGetToken(server, {
    account: {
      subjectId: "subject-gil",
      email: "gil@example.test",
      firstName: "Gil",
    },
  });
  token = accessToken;
  sub = decodeJwt(accessToken).sub as string;
  const [m] = await db
    .select({ ws: members.workspaceId })
    .from(members)
    .where(eq(members.userId, sub));
  ws = m!.ws;
  workId = (await createHat(db, ws, {
    slug: "work",
    name: "Work",
    description: "The job.",
  }))!.id;
  await createHat(db, ws, { slug: "home", name: "Home", description: "" });
  const created = await tool("create_project", {
    workspace_id: ws,
    name: "Code",
  });
  projectId = (created.project as { id: string }).id;
}, 60_000);

afterAll(async () => {
  if (server) await server.close();
  if (db) await closeTestDb(db);
});

describe("identity on goals and tasks (D75)", () => {
  it("a goal proposed under an identity records it; without one it has none", async () => {
    const { goal } = await goalWithTask("Ship the fix", "work");
    expect(goal.identity_id).toBe(workId);
    const plain = await goalWithTask("Plain goal");
    expect(plain.goal.identity_id).toBeNull();
    expect(
      await tool("propose_goal", {
        project_id: projectId,
        title: "Nope",
        body: "x",
        identity: "nope",
      }),
    ).toMatchObject({ error: expect.stringContaining("no_such_identity") });
  });

  it("a claim under another identity is refused; under none it records the goal's", async () => {
    const { taskId } = await goalWithTask("Refactor login", "work");
    expect(
      await tool("claim_task", { task_id: taskId, identity: "home" }),
    ).toMatchObject({ error: expect.stringContaining("identity_mismatch") });
    const claimed = await tool("claim_task", { task_id: taskId });
    expect((claimed.task as { identity_id: string }).identity_id).toBe(workId);
    const [row] = await db
      .select({ hat: tasks.workHatId, status: tasks.status })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.workspaceId, ws)));
    expect(row).toEqual({ hat: workId, status: "in_progress" });
  });

  it("a claim under the goal's identity, or any on a goal with none, records the agent's", async () => {
    const { taskId } = await goalWithTask("Write the tests", "work");
    const claimed = await tool("claim_task", {
      task_id: taskId,
      identity: "work",
    });
    expect(claimed).not.toHaveProperty("error");
    expect((claimed.task as { identity_id: string }).identity_id).toBe(workId);
    const plain = await goalWithTask("Plan the trip");
    const home = await tool("claim_task", {
      task_id: plain.taskId,
      identity: "home",
    });
    expect((home.task as { identity_id: string }).identity_id).not.toBeNull();
    expect((home.task as { identity_id: string }).identity_id).not.toBe(workId);
  });

  it("an app bound to an identity proposes under it without naming it", async () => {
    expect(await bindHat(db, sub, ws, CLAUDE_AI_CLIENT, workId)).toBe("bound");
    const goal = (
      await tool("propose_goal", {
        project_id: projectId,
        title: "Bound goal",
        body: "x",
      })
    ).goal as { identity_id: string };
    expect(goal.identity_id).toBe(workId);
    expect(await bindHat(db, sub, ws, CLAUDE_AI_CLIENT, null)).toBe("unbound");
  });
});
