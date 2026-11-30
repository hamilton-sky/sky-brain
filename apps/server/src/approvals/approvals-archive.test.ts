// An agent asks to archive done goals (D73): one request lists them, and only the person's yes
// archives. A no leaves the goal on the Board; a goal with work left, a draft, an archived goal,
// a Keeper's own goal or another brain's goal cannot be asked about.
import type { Actor } from "@sky-brain/shared/actor";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { goals, workspaces } from "@sky-brain/db/schema";
import * as h from "../testing/harness.ts";
import { seedGoal, seedTask } from "../testing/task-seeds.ts";
import { alice, seedTwoBrains } from "../testing/two-brains.ts";

let db: h.Db;
let server: h.TestServer;
let clock = new Date("2026-11-30T12:00:00Z");
let wsA: string;
let wsB: string;
let projectA: string;
let keepersA: string;
let projectB: string;

const librarian: Actor = {
  kind: "agent",
  agent_id: "mcp/claude.ai/librarian",
  on_behalf_of: "alice",
};

beforeAll(async () => {
  db = await h.createTestDb();
  wsA = await seedTwoBrains(db);
  const [b] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.name, "b"));
  wsB = b!.id;
  const project = (workspaceId: string, slug: string) =>
    h.seedProject(db, { workspaceId, slug, name: slug }).then((p) => p.id);
  projectA = await project(wsA, "home");
  keepersA = await project(wsA, "keepers");
  projectB = await project(wsB, "home");
  server = await h.startTestServer({ db, now: () => clock });
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await h.closeTestDb(db);
});

async function goalWith(
  statuses: ("done" | "pending")[],
  opts: { projectId?: string; workspaceId?: string; draft?: boolean } = {},
) {
  const g = await seedGoal(db, {
    workspaceId: opts.workspaceId ?? wsA,
    projectId: opts.projectId ?? projectA,
    title: "Ship it",
    status: opts.draft ? "draft" : "approved",
    approvedBy: opts.draft ? undefined : "alice",
    author: "alice",
  });
  for (const [i, status] of statuses.entries()) {
    await seedTask(db, { goalId: g.id, status, files: [`f${i}.ts`] });
  }
  return g.id;
}

// Each ask is two hours after the last, so no earlier request is still open.
function ask(items: unknown[], who: Actor = librarian) {
  clock = new Date(clock.getTime() + 2 * 3_600_000);
  return server
    .as(who)
    .post("/api/v1/approvals", { items, reason: "Archive done goals" });
}

async function archivedAt(id: string) {
  const [g] = await db.select().from(goals).where(eq(goals.id, id));
  return g!.archivedAt;
}

describe("asking to archive done goals", () => {
  it("one request lists done goals; the person's yes archives the picked ones only", async () => {
    const a = await goalWith(["done", "done"]);
    const b = await goalWith(["done"]);
    const c = await goalWith(["done"]);
    const res = await ask(
      [a, b, c].map((id) => ({ kind: "goal", id, archive: true })),
    );
    expect(res.status).toBe(201);
    const { id, items } = res.body.approval;
    expect(items.map((i: { archive: boolean }) => i.archive)).toEqual([
      true,
      true,
      true,
    ]);
    // Asking changes nothing.
    expect(await archivedAt(a)).toBeNull();
    // The agent cannot answer its own request.
    const self = await server
      .as(librarian)
      .post(`/api/v1/approvals/${id}/approve`, {});
    expect(self.status).toBe(403);
    const done = await server
      .as(alice)
      .post(`/api/v1/approvals/${id}/approve`, {
        items: [
          { id: a, action: "approve" },
          { id: b, action: "reject" },
        ],
      });
    expect(done.status).toBe(200);
    expect(
      done.body.approval.items.map((i: { outcome: string }) => i.outcome),
    ).toEqual(["approved", "rejected", "skipped"]);
    expect(await archivedAt(a)).toEqual(clock);
    expect(await archivedAt(b)).toBeNull();
    expect(await archivedAt(c)).toBeNull();
    const [g] = await db.select().from(goals).where(eq(goals.id, b));
    expect(g!.status).toBe("approved");
  });

  it("approve with no body archives every goal in the request", async () => {
    const a = await goalWith(["done"]);
    const b = await goalWith(["done"]);
    const { id } = (
      await ask([a, b].map((g) => ({ kind: "goal", id: g, archive: true })))
    ).body.approval;
    const res = await server
      .as(alice)
      .post(`/api/v1/approvals/${id}/approve`, {});
    expect(res.status).toBe(200);
    expect(await archivedAt(a)).not.toBeNull();
    expect(await archivedAt(b)).not.toBeNull();
  });

  it("a goal archived on the Board meanwhile reads as already done", async () => {
    const a = await goalWith(["done"]);
    const { id } = (await ask([{ kind: "goal", id: a, archive: true }])).body
      .approval;
    await server.as(alice).post(`/api/v1/goals/${a}/archive`, {});
    const read = await server.as(librarian).get(`/api/v1/approvals/${id}`);
    expect(read.body.approval.items[0].state).toBe("archived");
    expect(read.body.approval.items[0].outcome).toBe("approved");
  });

  it("a task added since the ask blocks it: nothing is archived", async () => {
    const a = await goalWith(["done"]);
    const { id } = (await ask([{ kind: "goal", id: a, archive: true }])).body
      .approval;
    await seedTask(db, { goalId: a, status: "pending", files: ["new.ts"] });
    const res = await server
      .as(alice)
      .post(`/api/v1/approvals/${id}/approve`, {});
    expect(res.status).toBe(409);
    expect(await archivedAt(a)).toBeNull();
  });
});

describe("what cannot be asked", () => {
  it("a goal with work left, a draft, or no tasks", async () => {
    for (const id of [
      await goalWith(["done", "pending"]),
      await goalWith(["done"], { draft: true }),
      await goalWith([]),
    ]) {
      const res = await ask([{ kind: "goal", id, archive: true }]);
      expect(res.status).toBe(409);
    }
  });

  it("an archived goal", async () => {
    const a = await goalWith(["done"]);
    await server.as(alice).post(`/api/v1/goals/${a}/archive`, {});
    expect((await ask([{ kind: "goal", id: a, archive: true }])).status).toBe(
      409,
    );
  });

  it("a Keeper's own goal", async () => {
    const k = await goalWith(["done"], { projectId: keepersA });
    expect((await ask([{ kind: "goal", id: k, archive: true }])).status).toBe(
      409,
    );
  });

  it("another person's goal reads as not found, and is not archived", async () => {
    const other = await goalWith(["done"], {
      workspaceId: wsB,
      projectId: projectB,
    });
    expect(
      (await ask([{ kind: "goal", id: other, archive: true }])).status,
    ).toBe(404);
    expect(await archivedAt(other)).toBeNull();
  });

  it("archive on an entry is refused", async () => {
    const e = await h.seedEntry(db, {
      workspaceId: wsA,
      trust: "proposed",
      title: "A note",
      body: "A note.",
      authorKind: "agent",
      author: "mcp/claude.ai/librarian",
    });
    expect(
      (await ask([{ kind: "entry", id: e.id, archive: true }])).status,
    ).toBe(400);
  });
});
