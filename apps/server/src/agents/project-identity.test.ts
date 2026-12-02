// Projects belong to an identity (D80): an agent working under an identity sees and takes only
// the projects and goals of that identity or of none; another identity's work is a 404. A goal
// proposed in a project inherits its identity. Only a person moves a project to an identity.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthTestServer } from "../testing/auth-harness.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import { CLAUDE_AI_CLIENT } from "../mcp/test/flow.ts";
import { bindHat, createHat, deleteHat } from "@sky-brain/board/agents/hats";
import { setProjectIdentity } from "@sky-brain/board/projects/project-identity";
import { createProject } from "@sky-brain/board/projects/projects-use-cases";
import {
  goalWithTask as made,
  signedIn,
  type Tool,
} from "./identity-fixture.ts";

let db: Db;
let server: AuthTestServer;
let tool: Tool;
let sub: string;
let ws: string;
let parentId: string;
let codeProject: string;
let kidProject: string;

const notFound = { error: expect.stringContaining("not_found") };
const goalWithTask = (project: string, title: string, identity?: string) =>
  made(db, tool, sub, project, title, identity);

const projectIds = async (identity?: string) =>
  (
    (await tool("list_projects", identity ? { identity } : {})).projects as {
      id: string;
    }[]
  ).map((p) => p.id);

beforeAll(async () => {
  db = await createTestDb();
  ({ server, tool, sub, ws } = await signedIn(
    db,
    "subject-noa",
    "noa@example.test",
  ));
  await createHat(db, ws, { slug: "work", name: "Work", description: "" });
  parentId = (await createHat(db, ws, {
    slug: "parent",
    name: "Parent",
    description: "The kids.",
  }))!.id;
  codeProject = (
    (await tool("create_project", { workspace_id: ws, name: "Code" }))
      .project as { id: string }
  ).id;
  const kid = (
    await tool("create_project", {
      workspace_id: ws,
      name: "Kid 1",
      identity: "parent",
    })
  ).project as { id: string; identity_id: string | null };
  expect(kid.identity_id).toBe(parentId);
  kidProject = kid.id;
}, 60_000);

afterAll(async () => {
  if (server) await server.close();
  if (db) await closeTestDb(db);
});

describe("projects belong to an identity (D80)", () => {
  it("an agent under another identity does not see the project; its own and none do", async () => {
    expect(await projectIds("work")).toEqual([codeProject]);
    expect(await projectIds("parent")).toEqual([codeProject, kidProject]);
    expect(await projectIds()).toEqual([codeProject, kidProject]);
  });

  it("a goal in the project inherits its identity and is hidden from Work", async () => {
    const { goal, taskId } = await goalWithTask(kidProject, "School trip");
    expect(goal.identity_id).toBe(parentId);
    const project = { project_id: kidProject, identity: "work" };
    expect(await tool("list_goals", project)).toMatchObject(notFound);
    expect(await tool("next_task", project)).toMatchObject(notFound);
    expect(
      await tool("get_goal", { goal_id: goal.id, identity: "work" }),
    ).toMatchObject(notFound);
    expect(
      await tool("claim_task", { task_id: taskId, identity: "work" }),
    ).toMatchObject(notFound);
    expect(
      await tool("propose_goal", { ...project, title: "x", body: "x" }),
    ).toMatchObject(notFound);
    expect(
      await tool("rename_project", { ...project, name: "Mine now" }),
    ).toMatchObject(notFound);
    const next = await tool("next_task", {
      project_id: kidProject,
      identity: "parent",
    });
    expect((next.task as { id: string }).id).toBe(taskId);
  });

  it("in a shared project, Work does not see or take a Parent goal", async () => {
    const parentGoal = await goalWithTask(codeProject, "Homework", "parent");
    const workGoal = await goalWithTask(codeProject, "Fix login", "work");
    const listed = await tool("list_goals", {
      project_id: codeProject,
      identity: "work",
    });
    const ids = (listed.goals as { id: string }[]).map((g) => g.id);
    expect(ids).toContain(workGoal.goal.id);
    expect(ids).not.toContain(parentGoal.goal.id);
    const next = await tool("next_task", {
      project_id: codeProject,
      identity: "work",
    });
    expect((next.task as { id: string }).id).toBe(workGoal.taskId);
    expect(
      await tool("claim_task", {
        task_id: parentGoal.taskId,
        identity: "work",
      }),
    ).toMatchObject(notFound);
    // With no identity, the agent sees it and the claim works under the goal's.
    const claimed = await tool("claim_task", { task_id: parentGoal.taskId });
    expect((claimed.task as { identity_id: string }).identity_id).toBe(
      parentId,
    );
  });

  it("an app bound to Work never sees Parent projects", async () => {
    const work = (await db.query.hats.findFirst({
      where: (h, { and, eq: is }) =>
        and(is(h.workspaceId, ws), is(h.slug, "work")),
    }))!;
    expect(await bindHat(db, sub, ws, CLAUDE_AI_CLIENT, work.id)).toBe("bound");
    expect(await projectIds()).toEqual([codeProject]);
    const made = (
      await tool("create_project", { workspace_id: ws, name: "Tools" })
    ).project as { identity_id: string };
    expect(made.identity_id).toBe(work.id);
    expect(await bindHat(db, sub, ws, CLAUDE_AI_CLIENT, null)).toBe("unbound");
  });

  it("only a person moves a project; an agent names only its own identity", async () => {
    const person = { actor: { kind: "human" as const, user_id: sub } };
    const agent = {
      actor: {
        kind: "agent" as const,
        agent_id: "mcp/claude.ai",
        on_behalf_of: sub,
      },
    };
    await expect(
      setProjectIdentity(db, agent, codeProject, { identity_id: parentId }),
    ).rejects.toMatchObject({ status: 403, code: "humans_only" });
    const moved = await setProjectIdentity(db, person, codeProject, {
      identity_id: parentId,
    });
    expect(moved.project.identity_id).toBe(parentId);
    const back = await setProjectIdentity(db, person, codeProject, {
      identity_id: null,
    });
    expect(back.project.identity_id).toBeNull();
    await expect(
      createProject(db, agent, {
        workspace_id: ws,
        name: "Sneaky",
        identity_id: parentId,
      }),
    ).rejects.toMatchObject({ status: 403, code: "identity_bound" });
    const mine = await createProject(db, person, {
      workspace_id: ws,
      name: "Kid 2",
      identity_id: parentId,
    });
    expect(mine.project.identity_id).toBe(parentId);
  });

  it("an identity is not deleted while a project belongs to it", async () => {
    expect(await deleteHat(db, ws, parentId)).toBe("in_use");
  });
});
