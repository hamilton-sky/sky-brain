// Keepers and Workers (D53 to D55, D57): profiles from templates, a Worker's hat, what an agent is
// doing now, the hat and agent menu, a role's instructions and skills, and approval items that
// carry a suggested memory type. Only a person manages profiles; every read is the person's own.
import type { Actor } from "@sky-brain/shared/actor";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { entries, hats, tasks, user } from "@sky-brain/db/schema";
import * as h from "../testing/harness.ts";
import { seedGoal, seedTask } from "../testing/task-seeds.ts";
import { whoami } from "../mcp/whoami.ts";
import { renderRole } from "../mcp/role-tool.ts";
import { roleCard } from "@sky-brain/board/agents/agent-roster";

let db: h.Db;
let server: h.TestServer;
let clock = new Date("2026-11-29T12:00:00Z");
let wsA: string;
let wsB: string;
let devHat: string;
let bobHat: string;

const alice: Actor = { kind: "human", user_id: "alice" };
const bob: Actor = { kind: "human", user_id: "bob" };
const aliceAgent = (slug?: string): Actor => ({
  kind: "agent",
  agent_id: slug ? `mcp/claude.ai/${slug}` : "mcp/claude.ai",
  on_behalf_of: "alice",
});

beforeAll(async () => {
  db = await h.createTestDb();
  wsA = (
    await h.seedWorkspace(db, {
      name: "a",
      members: [{ userId: "alice", role: "owner" }],
    })
  ).id;
  wsB = (
    await h.seedWorkspace(db, {
      name: "b",
      members: [{ userId: "bob", role: "owner" }],
    })
  ).id;
  const [dev] = await db
    .insert(hats)
    .values({ workspaceId: wsA, slug: "developer", name: "Developer" })
    .returning();
  const [other] = await db
    .insert(hats)
    .values({ workspaceId: wsB, slug: "parent", name: "Parent" })
    .returning();
  await db
    .insert(user)
    .values({ id: "alice", name: "alice", email: "alice@example.test" });
  devHat = dev!.id;
  bobHat = other!.id;
  server = await h.startTestServer({ db, now: () => clock });
}, 60_000);

// Two hours a test, so no earlier approval request is still open; then close up.
beforeEach(() => {
  clock = new Date(clock.getTime() + 2 * 3_600_000);
});
afterAll(() => server?.close().then(() => h.closeTestDb(db)));

const create = (who: Actor, body: Record<string, unknown>) =>
  server.as(who).post("/api/v1/agents/profiles", body);

describe("profiles from templates and hats", () => {
  it("a template brings its kind: the Librarian is a Keeper", async () => {
    const res = await create(alice, {
      slug: "librarian",
      display_name: "Librarian",
      template: "librarian",
    });
    expect(res.status).toBe(201);
    expect(res.body.profile).toMatchObject({
      kind: "steward",
      template: "librarian",
      hat_id: null,
    });
  });

  it("a Worker is created under the person's own hat", async () => {
    const res = await create(alice, {
      slug: "builder",
      display_name: "Builder",
      template: "builder",
      hat_id: devHat,
    });
    expect(res.status).toBe(201);
    expect(res.body.profile).toMatchObject({ kind: "worker", hat_id: devHat });
  });

  it("refuses another person's hat, a Keeper with a hat, and an unknown template", async () => {
    expect(
      (
        await create(alice, {
          slug: "reviewer",
          display_name: "Reviewer",
          hat_id: bobHat,
        })
      ).status,
    ).toBe(404);
    const keeper = await create(alice, {
      slug: "secretary",
      display_name: "Secretary",
      template: "secretary",
      hat_id: devHat,
    });
    expect(keeper.status).toBe(400);
    expect(keeper.body.error.code).toBe("keeper_no_hat");
    expect(
      (await create(alice, { slug: "x", display_name: "X", template: "ghost" }))
        .status,
    ).toBe(400);
  });

  it("PATCH moves a Worker between hats; never a Keeper, never onto another's hat", async () => {
    const made = await create(alice, {
      slug: "reviewer",
      display_name: "Reviewer",
      template: "reviewer",
    });
    const id = made.body.profile.id as string;
    const set = await server
      .as(alice)
      .patch(`/api/v1/agents/profiles/${id}`, { hat_id: devHat });
    expect(set.status).toBe(200);
    expect(
      (
        await server
          .as(alice)
          .patch(`/api/v1/agents/profiles/${id}`, { hat_id: bobHat })
      ).status,
    ).toBe(404);
    // Bob cannot touch Alice's profile.
    expect(
      (
        await server
          .as(bob)
          .patch(`/api/v1/agents/profiles/${id}`, { hat_id: null })
      ).status,
    ).toBe(404);
    // An agent cannot manage profiles at all (hard rule 3).
    expect(
      (
        await server
          .as(aliceAgent())
          .patch(`/api/v1/agents/profiles/${id}`, { hat_id: null })
      ).status,
    ).toBe(403);
    const list = await server.as(alice).get("/api/v1/agents");
    const lib = list.body.profiles.find(
      (p: { slug: string }) => p.slug === "librarian",
    );
    const keeper = await server
      .as(alice)
      .patch(`/api/v1/agents/profiles/${lib.id}`, { hat_id: devHat });
    expect(keeper.body.error.code).toBe("keeper_no_hat");
  });
});

describe("activity", () => {
  it("shows the task an agent holds, its proposals and its skills; only to its person", async () => {
    const project = await h.seedProject(db, {
      workspaceId: wsA,
      slug: "brain",
      name: "Brain",
    });
    const goal = await seedGoal(db, {
      workspaceId: wsA,
      projectId: project.id,
      status: "approved",
      approvedBy: "alice",
    });
    const task = await seedTask(db, { goalId: goal.id, title: "Sort notes" });
    await db
      .update(tasks)
      .set({
        status: "in_progress",
        holderActor: "agent:mcp/claude.ai/librarian",
        holderPerson: "alice",
        leaseExpiresAt: new Date(clock.getTime() + 600_000),
        claimSeq: 1,
      })
      .where(eq(tasks.id, task.id));
    await h.seedEntry(db, {
      workspaceId: wsA,
      trust: "proposed",
      title: "Link D54 to hats",
      body: "b",
      authorKind: "agent",
      author: "mcp/claude.ai/librarian",
      onBehalfOf: "alice",
    });
    await h.seedEntry(db, {
      workspaceId: wsA,
      layer: "long",
      title: "Link with one line of why",
      body: "b",
      memoryType: "procedural",
      forAgent: "librarian",
    });
    const list = await server.as(alice).get("/api/v1/agents");
    const lib = list.body.profiles.find(
      (p: { slug: string }) => p.slug === "librarian",
    );
    const res = await server
      .as(alice)
      .get(`/api/v1/agents/profiles/${lib.id}/activity`);
    expect(res.status).toBe(200);
    expect(res.body.activity.doing).toEqual([
      expect.objectContaining({ task_id: task.id, title: "Sort notes" }),
    ]);
    expect(res.body.activity.waiting).toBe(1);
    expect(
      res.body.activity.skills.map((s: { title: string }) => s.title),
    ).toEqual(["Link with one line of why"]);
    const bobs = await server
      .as(bob)
      .get(`/api/v1/agents/profiles/${lib.id}/activity`);
    expect(bobs.status).toBe(404);
  });
});

describe("menu and roles", () => {
  it("whoami's menu lists identities with their Workers and the Keepers", async () => {
    const me = await whoami(db, aliceAgent());
    expect(me.menu).toMatchObject({
      identities: [
        {
          identity: { slug: "developer" },
          workers: [{ slug: "builder" }, { slug: "reviewer" }],
        },
      ],
      keepers: [{ slug: "librarian" }],
      suggested: null,
    });
  });

  it("a bound app sees only its own role", async () => {
    const bound = {
      ...aliceAgent("builder"),
      profile: {
        id: "00000000-0000-4000-8000-000000000001",
        slug: "builder",
        display_name: "Builder",
      },
    } as Actor & { kind: "agent" };
    const me = await whoami(db, bound);
    expect(me.menu!.keepers).toEqual([]);
    expect(me.menu!.identities[0]!.workers).toEqual([
      { slug: "builder", display_name: "Builder" },
    ]);
    expect(me.menu!.suggested).toBe("builder");
  });

  it("role loads the template's instructions and the person's own skills, fenced", async () => {
    const card = await roleCard(db, "alice", "librarian");
    expect(card!.instructions.length).toBeGreaterThan(3);
    expect(card!.skills.map((s) => s.title)).toEqual([
      "Link with one line of why",
    ]);
    const text = renderRole(card!);
    expect(text).toContain("Keeper, no identity");
    expect(text).toContain("<sky-brain-context>");
    expect(await roleCard(db, "bob", "librarian")).toBeUndefined();
  });
});

describe("approval items with a memory type", () => {
  const proposed = (title: string) =>
    h.seedEntry(db, {
      workspaceId: wsA,
      trust: "proposed",
      title,
      body: `${title}.`,
      authorKind: "agent",
      author: "mcp/claude.ai/secretary",
    });

  it("approving applies the suggested type as the person's version", async () => {
    const e = await proposed("Met the school about the trip");
    const asked = await server
      .as(aliceAgent("secretary"))
      .post("/api/v1/approvals", {
        items: [{ kind: "entry", id: e.id, memory_type: "episodic" }],
        reason: "Triage",
      });
    expect(asked.status).toBe(201);
    expect(asked.body.approval.items[0]).toMatchObject({
      memory_type: "episodic",
      retype: false,
    });
    const done = await server
      .as(alice)
      .post(`/api/v1/approvals/${asked.body.approval.id}/approve`, {});
    expect(done.status).toBe(200);
    const [row] = await db.select().from(entries).where(eq(entries.id, e.id));
    expect(row).toMatchObject({ trust: "approved", memoryType: "episodic" });
  });

  it("the person's pick overrides the suggestion", async () => {
    const e = await proposed("Always run health first");
    const asked = await server
      .as(aliceAgent("secretary"))
      .post("/api/v1/approvals", {
        items: [{ kind: "entry", id: e.id, memory_type: "semantic" }],
        reason: "Triage",
      });
    await server
      .as(alice)
      .post(`/api/v1/approvals/${asked.body.approval.id}/approve`, {
        items: [{ id: e.id, action: "approve", memory_type: "procedural" }],
      });
    const [row] = await db.select().from(entries).where(eq(entries.id, e.id));
    expect(row!.memoryType).toBe("procedural");
  });

  it("re-typing an approved entry: yes changes only the type, no leaves it approved", async () => {
    const kept = await h.seedEntry(db, {
      workspaceId: wsA,
      layer: "long",
      title: "Keepers see all hats",
      body: "b",
    });
    const ask = () =>
      server.as(aliceAgent("librarian")).post("/api/v1/approvals", {
        items: [{ kind: "entry", id: kept.id, memory_type: "semantic" }],
        reason: "Sorting",
      });
    const no = await ask();
    expect(no.body.approval.items[0].retype).toBe(true);
    await server
      .as(alice)
      .post(`/api/v1/approvals/${no.body.approval.id}/approve`, {
        items: [{ id: kept.id, action: "reject" }],
      });
    let [row] = await db.select().from(entries).where(eq(entries.id, kept.id));
    expect(row).toMatchObject({ trust: "approved", memoryType: null });
    clock = new Date(clock.getTime() + 7_200_000);
    const yes = await ask();
    await server
      .as(alice)
      .post(`/api/v1/approvals/${yes.body.approval.id}/approve`, {});
    [row] = await db.select().from(entries).where(eq(entries.id, kept.id));
    expect(row).toMatchObject({ trust: "approved", memoryType: "semantic" });
  });

  it("an approved entry without a type is still refused", async () => {
    const kept = await h.seedEntry(db, {
      workspaceId: wsA,
      layer: "long",
      title: "Plain approved",
      body: "b",
    });
    const res = await server.as(aliceAgent()).post("/api/v1/approvals", {
      items: [{ kind: "entry", id: kept.id }],
      reason: "Again",
    });
    expect(res.status).toBe(409);
  });
});
