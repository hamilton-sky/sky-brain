// Package test for the health report (D82) against a migrated PGlite: each area finds what it
// should, a healthy brain reads ok, another brain is 404 (hard rule 4), and an agent under an
// identity never sees another identity's goal titles (D80).
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import { hats, keeperHeartbeats, projects, tasks } from "@sky-brain/db/schema";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { seedProject } from "@sky-brain/db/test-seeds";
import { seedEntry, seedWorkspace } from "@sky-brain/memory/test-seeds";
import { seedGoal, seedTask } from "@sky-brain/board/test-seeds";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { healthReport } from "./health.ts";

const DAY = 86_400_000;
const LATER = new Date(Date.now() + 20 * DAY);
const as = (user_id: string): CallContext => ({
  actor: { kind: "human", user_id },
});
const ana = as("ana");
const zed = as("zed");

let db: Db;
let ws: string;
let quiet: string;
let parentHat: { id: string; slug: string; name: string };

beforeAll(async () => {
  db = await createTestDb();
  ws = (
    await seedWorkspace(db, {
      name: "Ana's brain",
      members: [{ userId: "ana", role: "owner" }],
    })
  ).id;
  quiet = (
    await seedWorkspace(db, {
      name: "Zed's brain",
      members: [{ userId: "zed", role: "owner" }],
    })
  ).id;
  const [hat] = await db
    .insert(hats)
    .values({ workspaceId: ws, slug: "parent", name: "Parent" })
    .returning();
  parentHat = { id: hat!.id, slug: hat!.slug, name: hat!.name };
  const work = await seedProject(db, { workspaceId: ws, slug: "w", name: "W" });
  const kid = await seedProject(db, { workspaceId: ws, slug: "k", name: "K" });
  await db
    .update(projects)
    .set({ hatId: parentHat.id })
    .where(eq(projects.id, kid.id));

  const stalled = await seedGoal(db, {
    workspaceId: ws,
    projectId: work.id,
    title: "Stalled work goal",
    status: "approved",
    approvedBy: "ana",
  });
  await seedTask(db, { goalId: stalled.id, title: "still to do" });
  const broke = await seedTask(db, {
    goalId: stalled.id,
    title: "broke",
    status: "failed",
  });
  await db
    .update(tasks)
    .set({ updatedAt: new Date(+LATER - DAY) })
    .where(eq(tasks.id, broke.id));
  await seedGoal(db, {
    workspaceId: ws,
    projectId: work.id,
    title: "Old draft",
  });
  const secret = await seedGoal(db, {
    workspaceId: ws,
    projectId: kid.id,
    title: "Kid secret goal",
    status: "approved",
    approvedBy: "ana",
  });
  await seedTask(db, { goalId: secret.id, title: "kid task" });

  await seedEntry(db, {
    workspaceId: ws,
    trust: "proposed",
    kind: "decision",
    authorKind: "agent",
    author: "mcp/x",
    onBehalfOf: "ana",
    title: "Use Postgres",
    body: "b",
    expiresAt: new Date(+LATER + DAY),
  });
  await seedEntry(db, {
    workspaceId: ws,
    layer: "long",
    title: "use postgres",
    body: "b",
  });
  await seedEntry(db, {
    workspaceId: ws,
    layer: "long",
    topic: "question",
    title: "Which host for CI?",
    body: "?",
  });
}, 60_000);
afterAll(() => closeTestDb(db));

const area = (r: Awaited<ReturnType<typeof healthReport>>, name: string) =>
  r.indicators.find((i) => i.area === name)!;
const codes = (r: Awaited<ReturnType<typeof healthReport>>, name: string) =>
  area(r, name).findings.map((f) => f.code);

describe("health report", () => {
  it("flags the stopped heartbeat, stalled work, memory and open questions", async () => {
    const r = await healthReport(db, ana, ws, LATER);
    expect(r.level).toBe("alert");
    expect(codes(r, "agents")).toContain("heartbeat_never");
    expect(codes(r, "projects")).toEqual(
      expect.arrayContaining([
        "task_failed",
        "goal_abandoned",
        "draft_waiting",
      ]),
    );
    expect(codes(r, "memory")).toEqual(
      expect.arrayContaining([
        "duplicates",
        "proposals_stale",
        "claims_without_evidence",
        "inbox_fading",
      ]),
    );
    expect(codes(r, "knowledge")).toEqual(["open_question"]);
    expect(area(r, "approvals").level).toBe("ok");
  });

  it("calls a fresh heartbeat fine and says when it went stale", async () => {
    await db
      .insert(keeperHeartbeats)
      .values({ workspaceId: ws, lastSeenAt: new Date(+LATER - 3 * DAY) })
      .onConflictDoUpdate({
        target: keeperHeartbeats.workspaceId,
        set: { lastSeenAt: new Date(+LATER - 3 * DAY) },
      });
    const stale = await healthReport(db, ana, ws, LATER);
    const finding = area(stale, "agents").findings[0]!;
    expect(finding.code).toBe("heartbeat_stale");
    expect(finding.text).toContain("3 days ago");
    await db
      .update(keeperHeartbeats)
      .set({ lastSeenAt: new Date(+LATER - 3_600_000) })
      .where(eq(keeperHeartbeats.workspaceId, ws));
    const fresh = await healthReport(db, ana, ws, LATER);
    expect(codes(fresh, "agents")).not.toContain("heartbeat_stale");
  });

  it("reads ok for a quiet brain", async () => {
    const r = await healthReport(db, zed, quiet, new Date());
    expect(area(r, "projects").level).toBe("ok");
    expect(area(r, "memory").level).toBe("ok");
    expect(area(r, "projects").headline).toBe("No blocked or abandoned work");
  });

  it("refuses another brain with 404", async () => {
    await expect(healthReport(db, zed, ws, LATER)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("keeps another identity's goals out of an agent's report (D80)", async () => {
    const work: CallContext = {
      actor: {
        kind: "agent",
        agent_id: "mcp/x",
        on_behalf_of: "ana",
        hat: {
          id: "00000000-0000-4000-8000-000000000001",
          slug: "work",
          name: "Work",
        },
      },
    };
    const person = JSON.stringify(await healthReport(db, ana, ws, LATER));
    expect(person).toContain("Kid secret goal");
    const agent = JSON.stringify(await healthReport(db, work, ws, LATER));
    expect(agent).not.toContain("Kid secret goal");
    expect(agent).toContain("Old draft");
  });
});
