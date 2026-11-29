// The memory type (D53, D54, D56): an agent sets `memory_type` on its own proposed capture; a
// skill (`for_agent`) must be procedural; only a person changes the type of an entry after that;
// search and context filter by type; the packet's "How you work here" hands an agent its own
// profile's approved skills and never another profile's or another brain's.
import type { Actor } from "@sky-brain/shared/actor";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closeTestDb,
  createTestDb,
  seedEntry,
  seedWorkspace,
  startTestServer,
  type Db,
  type TestServer,
} from "../testing/harness.ts";

let db: Db;
let server: TestServer;
let wsA: string;
let wsB: string;

const alice: Actor = { kind: "human", user_id: "alice" };
const agent = (slug?: string, who = "alice"): Actor => ({
  kind: "agent",
  agent_id: slug ? `mcp/claude.ai/${slug}` : "mcp/claude.ai",
  on_behalf_of: who,
  ...(slug
    ? {
        profile: {
          id: "00000000-0000-4000-8000-000000000001",
          slug,
          display_name: slug,
        },
      }
    : {}),
});
const bob: Actor = { kind: "human", user_id: "bob" };

const note = (extra: Record<string, unknown> = {}) => ({
  kind: "observation",
  title: "The hats PR broke the approval link",
  body: "On 26 Nov the approval link 404ed after the hats PR.",
  summary: "Approval link broke after the hats PR.",
  refs: ["https://github.com/hamilton-sky/sky-brain/pull/49"],
  ...extra,
});

beforeAll(async () => {
  db = await createTestDb();
  wsA = (
    await seedWorkspace(db, {
      name: "a",
      members: [{ userId: "alice", role: "owner" }],
    })
  ).id;
  wsB = (
    await seedWorkspace(db, {
      name: "b",
      members: [{ userId: "bob", role: "owner" }],
    })
  ).id;
  server = await startTestServer({ db });
}, 60_000);

afterAll(async () => {
  if (server) await server.close();
  if (db) await closeTestDb(db);
});

describe("memory type on capture", () => {
  it("an agent sets the type of its own proposed entry", async () => {
    const res = await server
      .as(agent())
      .post("/api/v1/entries", note({ memory_type: "episodic" }));
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      trust: "proposed",
      memory_type: "episodic",
      for_agent: null,
    });
    const got = await server
      .as(alice)
      .get(`/api/v1/entries/${res.body.entry.id}`);
    expect(got.body.versions[0]).toMatchObject({ memory_type: "episodic" });
  });

  it("leaves the type empty when none is given", async () => {
    const res = await server.as(agent()).post("/api/v1/entries", note());
    expect(res.body.entry.memory_type).toBeNull();
  });

  it("refuses a skill that is not procedural", async () => {
    const res = await server
      .as(agent())
      .post(
        "/api/v1/entries",
        note({ memory_type: "semantic", for_agent: "builder" }),
      );
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("skill_needs_procedural");
  });

  it("refuses an unknown type", async () => {
    const res = await server
      .as(agent())
      .post("/api/v1/entries", note({ memory_type: "sensory" }));
    expect(res.status).toBe(400);
  });
});

describe("changing the type", () => {
  it("a person changes it as a new version; the old version keeps the old type", async () => {
    const made = await server
      .as(agent())
      .post("/api/v1/entries", note({ memory_type: "episodic" }));
    const id = made.body.entry.id as string;
    const res = await server
      .as(alice)
      .post(`/api/v1/entries/${id}/versions`, { memory_type: "semantic" });
    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      memory_type: "semantic",
      version: 2,
    });
    const got = await server.as(alice).get(`/api/v1/entries/${id}`);
    expect(
      got.body.versions.map((v: { memory_type: string }) => v.memory_type),
    ).toEqual(["episodic", "semantic"]);
    const cleared = await server
      .as(alice)
      .post(`/api/v1/entries/${id}/versions`, { memory_type: null });
    expect(cleared.body.entry.memory_type).toBeNull();
  });

  it("sorting a proposed entry keeps it proposed; editing its text approves it", async () => {
    const made = await server.as(agent()).post("/api/v1/entries", note());
    const id = made.body.entry.id as string;
    const sorted = await server
      .as(alice)
      .post(`/api/v1/entries/${id}/versions`, { memory_type: "episodic" });
    expect(sorted.body.entry).toMatchObject({
      trust: "proposed",
      memory_type: "episodic",
    });
    const edited = await server
      .as(alice)
      .post(`/api/v1/entries/${id}/versions`, { title: "Approval link broke" });
    expect(edited.body.entry).toMatchObject({
      trust: "approved",
      memory_type: "episodic",
    });
  });

  it("an agent cannot change it", async () => {
    const made = await server.as(agent()).post("/api/v1/entries", note());
    const res = await server
      .as(agent())
      .post(`/api/v1/entries/${made.body.entry.id}/versions`, {
        memory_type: "procedural",
      });
    expect(res.status).toBe(403);
  });
});

describe("type filter", () => {
  it("search returns only that type, and nothing from another brain", async () => {
    await seedEntry(db, {
      workspaceId: wsA,
      layer: "long",
      title: "Gamma ray procedure",
      body: "gamma",
      memoryType: "procedural",
    });
    await seedEntry(db, {
      workspaceId: wsA,
      layer: "long",
      title: "Gamma ray fact",
      body: "gamma",
      memoryType: "semantic",
    });
    await seedEntry(db, {
      workspaceId: wsB,
      layer: "long",
      title: "Gamma ray procedure of bob",
      body: "gamma",
      memoryType: "procedural",
    });
    const res = await server
      .as(alice)
      .get("/api/v1/entries?q=gamma&type=procedural");
    expect(res.status).toBe(200);
    expect(res.body.entries.map((e: { title: string }) => e.title)).toEqual([
      "Gamma ray procedure",
    ]);
    const bobs = await server
      .as(bob)
      .get(`/api/v1/entries?q=gamma&type=procedural&workspace_id=${wsA}`);
    expect(bobs.status).toBe(404);
  });

  it("context narrows Relevant to the type", async () => {
    const res = await server
      .as(alice)
      .get("/api/v1/entries/context?q=gamma%20ray&type=semantic");
    expect(res.status).toBe(200);
    expect(
      res.body.context.relevant.map((e: { title: string }) => e.title),
    ).toEqual(["Gamma ray fact"]);
  });
});

describe("How you work here", () => {
  it("hands an agent its own skills first, untagged ones next, never another profile's", async () => {
    const seed = (title: string, extra: Record<string, unknown>) =>
      seedEntry(db, {
        workspaceId: wsA,
        layer: "long",
        title,
        body: "skill",
        memoryType: "procedural",
        ...extra,
      });
    await seed("Run pnpm health before a PR", { forAgent: "builder" });
    await seed("File lessons by agent", { forAgent: "librarian" });
    await seed("Write short summaries", {});
    await seed("Proposed skill", { forAgent: "builder", trust: "proposed" });
    await seedEntry(db, {
      workspaceId: wsB,
      layer: "long",
      title: "Bob's builder skill",
      body: "skill",
      memoryType: "procedural",
      forAgent: "builder",
    });
    const res = await server
      .as(agent("builder"))
      .get("/api/v1/entries/context?q=unrelated%20words");
    const titles = res.body.context.skills.map(
      (e: { title: string }) => e.title,
    );
    expect(titles[0]).toBe("Run pnpm health before a PR");
    expect(titles).toContain("Write short summaries");
    expect(titles).not.toContain("File lessons by agent");
    expect(titles).not.toContain("Proposed skill");
    expect(titles).not.toContain("Bob's builder skill");
    expect(res.body.context.text).toContain("## How you work here");
    expect(res.body.context.text).toContain("skill of builder");
  });

  it("a Guest agent gets only untagged skills", async () => {
    const res = await server
      .as(agent())
      .get("/api/v1/entries/context?q=unrelated%20words");
    const titles = res.body.context.skills.map(
      (e: { title: string }) => e.title,
    );
    expect(titles).toContain("Write short summaries");
    expect(titles).not.toContain("Run pnpm health before a PR");
  });
});
