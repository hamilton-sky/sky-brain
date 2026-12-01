// Package test for the task use cases, without the app (docs/PACKAGES.md): claim, renew and done
// against a migrated PGlite, called with a CallContext as a route or an MCP tool would. Another
// workspace cannot see the task (hard rule 4), a viewer cannot claim it, and a done task's
// dependent becomes ready.
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { seedProject } from "@sky-brain/db/test-seeds";
import { outcomeOf } from "@sky-brain/kernel/policy/policy-testing";
import { seedWorkspace } from "@sky-brain/memory/test-seeds";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedGoal, seedTask } from "../test-seeds.ts";
import { claimTask } from "./claim.ts";
import { reportTasks } from "./report.ts";

const T = new Date("2026-12-01T10:00:00Z");
const as = (user_id: string): CallContext => ({
  actor: { kind: "human", user_id },
});
const ana = as("ana");
const vic = as("vic");
const zed = as("zed");

let db: Db;
let first: string;
let second: string;

beforeAll(async () => {
  db = await createTestDb();
  const ws = await seedWorkspace(db, {
    name: "Ana's brain",
    members: [
      { userId: "ana", role: "owner" },
      { userId: "vic", role: "viewer" },
    ],
  });
  await seedWorkspace(db, {
    name: "Zed's brain",
    members: [{ userId: "zed", role: "owner" }],
  });
  const project = await seedProject(db, {
    workspaceId: ws.id,
    slug: "p",
    name: "P",
  });
  const goal = await seedGoal(db, {
    workspaceId: ws.id,
    projectId: project.id,
    status: "approved",
    approvedBy: "ana",
    author: "ana",
  });
  first = (await seedTask(db, { goalId: goal.id, title: "first" })).id;
  second = (
    await seedTask(db, { goalId: goal.id, title: "second", dependsOn: [first] })
  ).id;
}, 60_000);
afterAll(() => closeTestDb(db));

const claim = (ctx: CallContext, id: string) =>
  claimTask(db, ctx, { id, branch: null }, T, undefined);

describe("task use cases", () => {
  it("another workspace's person cannot see the task: 404", async () => {
    expect(await outcomeOf(claim(zed, first))).toBe("404 not_found");
  });

  it("a viewer cannot claim it: 403 role_cannot_write", async () => {
    expect(await outcomeOf(claim(vic, first))).toBe("403 role_cannot_write");
  });

  it("the second task waits for the first: 409 not_ready", async () => {
    expect(await outcomeOf(claim(ana, second))).toBe("409 not_ready");
  });

  it("the owner claims, renews and finishes it; the dependent becomes ready", async () => {
    const { task, lease } = await claim(ana, first);
    expect(task.status).toBe("in_progress");
    const report = reportTasks(db);
    await report.renew(ana, first, { claim_seq: lease.claim_seq }, T);
    const done = await report.done(
      ana,
      first,
      { claim_seq: lease.claim_seq, proof: { summary: "done" } },
      T,
    );
    expect(done.task.status).toBe("done");
    expect(done.newly_ready).toEqual([second]);
  });
});
