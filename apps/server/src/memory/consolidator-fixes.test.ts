// D76, from the Consolidator's first run: an agent's `entry:` ref must name a real entry in the
// same brain; `search { since }` reads only what is new; a kept copy (D70) hides its Inbox
// original in search and in the context packet.
import type { Actor } from "@sky-brain/shared/actor";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as h from "../testing/harness.ts";

let db: h.Db;
let server: h.TestServer;
/** Alice's brain and Bob's, which Alice's agent must never reach. */
const ws = { alice: "", bob: "" };
const seedEntry = (...args: Parameters<typeof h.seedEntry>) =>
  h.seedEntry(...args);

const alice: Actor = { kind: "human", user_id: "alice" };
const agent: Actor = {
  kind: "agent",
  agent_id: "mcp/claude.ai",
  on_behalf_of: "alice",
};

const gist = (refs: string[]) => ({
  kind: "observation",
  title: "Three episodes agree",
  body: "A gist from three episodes.",
  summary: "A gist.",
  refs,
});

beforeAll(async () => {
  db = await h.createTestDb();
  for (const owner of ["alice", "bob"] as const) {
    const brain = await h.seedWorkspace(db, {
      name: owner,
      members: [{ userId: owner, role: "owner" }],
    });
    ws[owner] = brain.id;
  }
  server = await h.startTestServer({ db });
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await h.closeTestDb(db);
});

describe("entry refs must be real (D76)", () => {
  it("accepts an agent's ref to an entry in the same brain", async () => {
    const { id } = await seedEntry(db, {
      workspaceId: ws.alice,
      title: "An episode",
      body: "It happened.",
    });
    const res = await server
      .as(agent)
      .post(
        "/api/v1/entries",
        gist([`entry:${id}`, "https://example.com/pr/1"]),
      );
    expect(res.status).toBe(201);
  });

  it("refuses a ref to an id that does not exist", async () => {
    const res = await server
      .as(agent)
      .post(
        "/api/v1/entries",
        gist(["entry:52e2ca89-dea2-4dca-a3f6-ea4ae9fcd0b3"]),
      );
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("unknown_ref");
    expect(res.body.error.field).toBe("refs.0");
  });

  it("refuses a short or malformed entry id", async () => {
    const res = await server
      .as(agent)
      .post("/api/v1/entries", gist(["https://x.dev", "entry:52e2ca89"]));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("unknown_ref");
    expect(res.body.error.field).toBe("refs.1");
  });

  it("refuses a ref to an entry in another brain", async () => {
    const { id } = await seedEntry(db, {
      workspaceId: ws.bob,
      title: "Bob's episode",
      body: "Private.",
    });
    const res = await server
      .as(agent)
      .post("/api/v1/entries", gist([`entry:${id}`]));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("unknown_ref");
  });

  it("does not check a person's own write", async () => {
    const res = await server
      .as(alice)
      .post(
        "/api/v1/entries",
        gist(["entry:52e2ca89-dea2-4dca-a3f6-ea4ae9fcd0b3"]),
      );
    expect(res.status).toBe(201);
  });
});

describe("search since (D76)", () => {
  it("returns only entries created after the time", async () => {
    const old = await seedEntry(db, {
      workspaceId: ws.alice,
      title: "Cursor old item",
      body: "Seen last night.",
    });
    await new Promise((r) => setTimeout(r, 30));
    const since = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 30));
    const fresh = await seedEntry(db, {
      workspaceId: ws.alice,
      title: "Cursor new item",
      body: "Came in today.",
    });
    const res = await server
      .as(agent)
      .get(`/api/v1/entries?q=cursor&layer=short&since=${since}`);
    expect(res.status).toBe(200);
    const ids = res.body.entries.map((e: { id: string }) => e.id);
    expect(ids).toContain(fresh.id);
    expect(ids).not.toContain(old.id);
  });

  it("refuses a since that is not a time", async () => {
    const res = await server
      .as(agent)
      .get("/api/v1/entries?layer=short&since=yesterday");
    expect(res.status).toBe(400);
  });
});

describe("a kept copy hides its Inbox original (D76)", () => {
  let original: string;
  let copy: string;
  beforeAll(async () => {
    original = (
      await seedEntry(db, {
        workspaceId: ws.alice,
        title: "Zebra lesson about migrations",
        body: "Take the number from main.",
        memoryType: "procedural",
        topic: "lesson",
      })
    ).id;
    const mems = await server
      .as(alice)
      .get(`/api/v1/memories?workspace_id=${ws.alice}`);
    const long = mems.body.memories.find(
      (m: { layer: string }) => m.layer === "long",
    );
    // The person keeps it in Long-term memory: a copy with ref entry:<original> (D70).
    const kept = await server.as(alice).post("/api/v1/entries", {
      memory_id: long.id,
      kind: "observation",
      topic: "lesson",
      memory_type: "procedural",
      title: "Zebra lesson about migrations",
      body: "Take the number from main.",
      summary: "Take the number from main.",
      refs: ["https://example.com/pr/65", `entry:${original}`],
    });
    expect(kept.status).toBe(201);
    copy = kept.body.entry.id;
  });

  it("search shows the copy only", async () => {
    const res = await server
      .as(agent)
      .get("/api/v1/entries?q=zebra%20migrations");
    const ids = res.body.entries.map((e: { id: string }) => e.id);
    expect(ids).toContain(copy);
    expect(ids).not.toContain(original);
  });

  it("the original is still listed in its own layer and readable", async () => {
    const res = await server
      .as(agent)
      .get("/api/v1/entries?q=zebra&layer=short");
    expect(res.body.entries.map((e: { id: string }) => e.id)).toContain(
      original,
    );
    const got = await server.as(agent).get(`/api/v1/entries/${original}`);
    expect(got.status).toBe(200);
  });

  it("the packet's skills show the copy once", async () => {
    const res = await server
      .as(agent)
      .get("/api/v1/entries/context?q=zebra%20migrations");
    expect(res.status).toBe(200);
    const all = [...res.body.context.skills, ...res.body.context.relevant].map(
      (e: { id: string }) => e.id,
    );
    expect(all.filter((id: string) => id === copy)).toHaveLength(1);
    expect(all).not.toContain(original);
  });
});
