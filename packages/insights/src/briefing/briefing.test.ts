// Package test for the briefing and agent performance (D85): counts come from task events and the
// person's decisions on proposals; a lease that ran out counts against its holder; the briefing
// lists what waits for the person; another brain is 404 (hard rule 4).
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import { taskEvents } from "@sky-brain/db/schema";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { seedProject } from "@sky-brain/db/test-seeds";
import { seedEntry, seedWorkspace } from "@sky-brain/memory/test-seeds";
import { seedGoal, seedTask } from "@sky-brain/board/test-seeds";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { briefing } from "./briefing.ts";
import { agentPerformance } from "./performance.ts";

const NOW = new Date(Date.now() + 60_000);
const ana: CallContext = { actor: { kind: "human", user_id: "ana" } };
const zed: CallContext = { actor: { kind: "human", user_id: "zed" } };
const BUILDER = "mcp/claude.ai/builder";

let db: Db;
let ws: string;

beforeAll(async () => {
  db = await createTestDb();
  ws = (
    await seedWorkspace(db, {
      name: "Ana",
      members: [{ userId: "ana", role: "owner" }],
    })
  ).id;
  await seedWorkspace(db, {
    name: "Zed",
    members: [{ userId: "zed", role: "owner" }],
  });
  const project = await seedProject(db, {
    workspaceId: ws,
    slug: "sky",
    name: "Sky brain",
  });
  const goal = await seedGoal(db, {
    workspaceId: ws,
    projectId: project.id,
    title: "Ship health",
    status: "approved",
    approvedBy: "ana",
  });
  const a = await seedTask(db, { goalId: goal.id, title: "a", status: "done" });
  const b = await seedTask(db, { goalId: goal.id, title: "b", status: "done" });
  await seedGoal(db, {
    workspaceId: ws,
    projectId: project.id,
    title: "Draft plan",
  });
  const ev = (
    taskId: string,
    kind: "claimed" | "done" | "failed" | "reclaimed",
    actor: string,
    details = {},
  ) => ({
    workspaceId: ws,
    taskId,
    kind,
    actor,
    onBehalfOf: "ana",
    claimSeq: 1,
    details,
    at: new Date(+NOW - 3_600_000),
  });
  await db.insert(taskEvents).values([
    ev(a.id, "claimed", `agent:${BUILDER}`),
    ev(a.id, "failed", `agent:${BUILDER}`),
    ev(a.id, "claimed", `agent:${BUILDER}`),
    ev(a.id, "done", `agent:${BUILDER}`),
    ev(b.id, "claimed", "agent:mcp/chatgpt.com"),
    ev(b.id, "reclaimed", `agent:${BUILDER}`, {
      from_actor: "agent:mcp/chatgpt.com",
    }),
    ev(b.id, "claimed", `agent:${BUILDER}`),
    ev(b.id, "done", `agent:${BUILDER}`),
  ]);
  for (const trust of ["approved", "rejected", "proposed"] as const) {
    await seedEntry(db, {
      workspaceId: ws,
      trust,
      authorKind: "agent",
      author: BUILDER,
      onBehalfOf: "ana",
      title: `proposal ${trust}`,
      body: "b",
      expiresAt: new Date(+NOW + 86_400_000 * 10),
    });
  }
}, 60_000);
afterAll(() => closeTestDb(db));

describe("agent performance", () => {
  it("counts outcomes from events and the person's decisions", async () => {
    const { agents } = await agentPerformance(db, ana, { days: 30 }, NOW);
    const builder = agents.find((a) => a.agent === BUILDER)!;
    expect(builder).toMatchObject({
      claimed: 3,
      done: 2,
      failed: 1,
      redone: 1,
      proposals: { approved: 1, rejected: 1, pending: 1 },
      rejection_rate: 0.5,
    });
    expect(builder.note).toContain("Finished 2 of 3 claimed");
    const codex = agents.find((a) => a.agent === "mcp/chatgpt.com")!;
    expect(codex).toMatchObject({ claimed: 1, expired: 1, done: 0 });
  });

  it("refuses another brain", async () => {
    await expect(
      agentPerformance(db, zed, { workspace_id: ws, days: 30 }, NOW),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("briefing", () => {
  it("lists what waits for the person and how the agents did", async () => {
    const b = await briefing(db, ana, { days: 1 }, NOW);
    const sky = b.projects.find((p) => p.name === "Sky brain")!;
    expect(sky.waiting_for_person.map((w) => w.title)).toContain("Draft plan");
    expect(b.priorities.join("\n")).toContain('approve "Draft plan"');
    expect(b.agents.map((a) => a.agent)).toContain(BUILDER);
    expect(b.text.startsWith("<sky-brain-briefing>")).toBe(true);
    expect(b.text).toContain("**What matters now**");
  });

  it("refuses another brain", async () => {
    await expect(
      briefing(db, zed, { workspace_id: ws, days: 1 }, NOW),
    ).rejects.toMatchObject({ status: 404 });
  });
});
