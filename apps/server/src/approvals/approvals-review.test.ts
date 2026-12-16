import { eq } from "drizzle-orm";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { entries } from "@sky-brain/db/schema";
import * as h from "../testing/harness.ts";
import { seedReviewQueue } from "../testing/review-queue.ts";

let db: h.Db;
let server: h.TestServer;
let wsA: string;
let wsB: string;
const alice = { kind: "human", user_id: "alice" } as const;
const eve = { kind: "human", user_id: "eve" } as const;
const aliceAgent = {
  kind: "agent",
  agent_id: "mcp/claude.ai/po",
  on_behalf_of: "alice",
} as const;

beforeAll(async () => {
  db = await h.createTestDb();
  wsA = (
    await h.seedWorkspace(db, {
      name: "Exports",
      members: [
        { userId: "alice", role: "owner" },
        { userId: "eve", role: "editor" },
      ],
    })
  ).id;
  wsB = (
    await h.seedWorkspace(db, {
      name: "Separate workspace",
      members: [{ userId: "bob", role: "owner" }],
    })
  ).id;
  server = await h.startTestServer({ db });
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await h.closeTestDb(db);
});

function ask(
  items: {
    kind: "entry";
    id: string;
    revises?: string;
    contradicts?: string;
  }[],
) {
  return server
    .as(aliceAgent)
    .post("/api/v1/approvals", { items, reason: "Compare export choices" });
}

describe("review evidence", () => {
  const approved = (
    title: string,
    workspaceId = wsA,
    layer: "core" | "short" = "short",
  ) =>
    h.seedEntry(db, {
      workspaceId,
      kind: "decision",
      layer,
      title,
      body: `${title} text`,
    });

  async function proposal(refs?: string[]) {
    const response = await server.as(aliceAgent).post("/api/v1/entries", {
      workspace_id: wsA,
      kind: "decision",
      title: "New export policy",
      body: "Use TSV",
      summary: "Use TSV",
      refs,
    });
    expect(response.status).toBe(201);
    return response.body.entry.id as string;
  }

  it("compares explicit same-workspace decisions and leaves ordinary references unmarked", async () => {
    const baseline = await approved("CSV is approved");
    const id = await proposal([`entry:${baseline.id}`]);
    const ordinary = await ask([{ kind: "entry", id }]);
    const evidence = await ask([
      { kind: "entry", id, revises: baseline.id, contradicts: baseline.id },
    ]);
    expect(ordinary.status).toBe(201);
    expect(evidence.status).toBe(201);
    const read = (approvalId: string) =>
      server.as(alice).get(`/api/v1/approvals/${approvalId}`);
    const plain = await read(ordinary.body.approval.id);
    expect(plain.body.approval.items[0].proposal).toEqual({
      body: "Use TSV",
      refs: [`entry:${baseline.id}`],
    });
    expect(ordinary.body.approval.items[0]).not.toHaveProperty("proposal");
    expect(plain.body.approval.items[0]).not.toHaveProperty("conflict");
    expect(plain.body.approval.items[0]).not.toHaveProperty("revision");
    const marked = await read(evidence.body.approval.id);
    expect(marked.body.approval.items[0]).toMatchObject({
      version_pin: "proposed|v1",
      operation: "revise",
      revision: {
        previous: "CSV is approved\n\nCSV is approved text",
        proposed: "New export policy\n\nUse TSV",
      },
      conflict: {
        id: baseline.id,
        title: "CSV is approved",
        body: "CSV is approved text",
      },
    });

    const updated = await server
      .as(alice)
      .post(`/api/v1/entries/${baseline.id}/versions`, {
        body: "Unrelated newer text",
      });
    expect(updated.status).toBe(201);
    const stale = await read(evidence.body.approval.id);
    expect(stale.body.approval.items[0]).toMatchObject({ changed: true });
    expect(stale.text).not.toContain("Unrelated newer text");
    expect(stale.body.approval.items[0]).not.toHaveProperty("revision");
    const decided = await server
      .as(alice)
      .post(`/api/v1/approvals/${evidence.body.approval.id}/approve`);
    expect(decided.status).toBe(409);
    const [proposalState] = await db
      .select({ trust: entries.trust })
      .from(entries)
      .where(eq(entries.id, id));
    expect(proposalState?.trust).toBe("proposed");
  });

  it("refuses a different workspace and withholds a restricted decision from an editor", async () => {
    const hidden = await approved("Private baseline", wsA, "core");
    const outside = await approved("Another workspace", wsB);
    const id = await proposal([`entry:${hidden.id}`]);
    const foreign = await ask([{ kind: "entry", id, revises: outside.id }]);
    expect(foreign.status).toBe(400);
    const request = await server.as(alice).post("/api/v1/approvals", {
      reason: "Compare export choices",
      items: [
        { kind: "entry", id, revises: hidden.id, contradicts: hidden.id },
      ],
    });
    expect(request.status).toBe(201);
    const response = await server
      .as(eve)
      .get(`/api/v1/approvals/${request.body.approval.id}`);
    expect(response.status).toBe(200);
    expect(response.body.approval.items[0]).not.toHaveProperty("conflict");
    expect(response.body.approval.items[0].proposal).toEqual({
      body: "Use TSV",
      refs: [],
    });
    expect(response.body.approval.items[0]).not.toHaveProperty("revision");
    expect(response.text).not.toContain(hidden.id);
    expect(response.text).not.toContain("Private baseline");
  });
});

it("seeds the same four requests for both review views", async () => {
  const queue = await seedReviewQueue(db, server);
  const reviewer = server.as({ kind: "human", user_id: "review-owner" });
  const response = await reviewer.get("/api/v1/approvals");
  expect(response.status).toBe(200);
  const list = response.body.approvals;
  expect(list).toHaveLength(4);
  const items = (id: string) =>
    list.find((request: { id: string }) => request.id === id).items;
  expect(items(queue.conflictRequest)[0]).toMatchObject({
    id: queue.conflict,
    conflict: { title: "Export compatibility" },
  });
  expect(items(queue.original)[0]).toMatchObject({ id: queue.repeat });
  expect(items(queue.mixed)).toMatchObject([
    { id: queue.repeat },
    { id: queue.alternate },
  ]);
  expect(items(queue.print)).toMatchObject([
    { id: queue.independent, changed: false },
    { id: queue.stale, changed: true },
  ]);
  expect(items(queue.print)[1]).not.toHaveProperty("proposal");
});

it("records the replaced decision when the person approves a revision (D84)", async () => {
  const old = await h.seedEntry(db, {
    workspaceId: wsA,
    kind: "decision",
    layer: "long",
    title: "Ship on Render",
    body: "Render hosts the server",
  });
  const created = await server.as(aliceAgent).post("/api/v1/entries", {
    workspace_id: wsA,
    kind: "decision",
    title: "Ship on Vercel",
    body: "Vercel hosts everything",
    summary: "Vercel hosts everything",
    refs: [`entry:${old.id}`],
  });
  const asked = await ask([
    { kind: "entry", id: created.body.entry.id, revises: old.id },
  ]);
  expect(asked.status).toBe(201);
  const yes = await server
    .as(alice)
    .post(`/api/v1/approvals/${asked.body.approval.id}/approve`, {});
  expect(yes.status).toBe(200);
  const view = await server
    .as(alice)
    .get(`/api/v1/insights/decisions?workspace_id=${wsA}&limit=50`);
  expect(view.status).toBe(200);
  const state = (id: string) =>
    view.body.decisions.find((d: { entry_id: string }) => d.entry_id === id);
  expect(state(old.id)).toMatchObject({
    state: "replaced",
    because: [{ entry_id: created.body.entry.id }],
  });
  expect(state(created.body.entry.id).state).toBe("current");
});
