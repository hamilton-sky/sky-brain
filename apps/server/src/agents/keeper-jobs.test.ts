// Keeper jobs (D60, D65): five new Inbox items make the Secretary ask to run (at most once a
// day, D72), items the person
// keeps in Long-term memory make the Librarian ask, and a done goal can be archived or sent to
// Long-term memory. Jobs wait on the Board in the brain's Keepers project; in Ask me mode each
// job waits for the person's Approve, and only a person archives or sends a goal.
import type { Actor } from "@sky-brain/shared/actor";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { goals, memories, projects, tasks } from "@sky-brain/db/schema";
import * as h from "../testing/harness.ts";
import { seedGoal, seedTask } from "../testing/task-seeds.ts";
import {
  closeKeeperWorld,
  keeperWorld,
  type KeeperWorld,
} from "../testing/keeper-world.ts";
import { alice, aliceAgent, bob } from "../testing/two-brains.ts";

let w: KeeperWorld | undefined;
let db: h.Db;
let server: h.TestServer;
let clock = new Date("2026-11-29T12:00:00Z");
let wsA: string;
let workProject: string;

const appAgent = (id: string): Actor => ({
  kind: "agent",
  agent_id: id,
  on_behalf_of: "alice",
});

beforeAll(async () => {
  w = await keeperWorld(() => clock);
  ({ db, server, wsA, workProject } = w);
}, 60_000);
afterAll(() => closeKeeperWorld(w));
// A fresh hour each test, so no approval request from an earlier one is still open.
beforeEach(() => void (clock = new Date(+clock + 7_200_000)));

const capture = (who: Actor, title: string, extra = {}) =>
  server.as(who).post("/api/v1/entries", {
    workspace_id: wsA,
    kind: "fact",
    title,
    body: `${title}.`,
    summary: title,
    ...extra,
  });

async function keepersProject(ws: string) {
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.workspaceId, ws), eq(projects.slug, "keepers")));
  return row;
}

async function standing(title: string) {
  const project = await keepersProject(wsA);
  const [goal] = await db
    .select()
    .from(goals)
    .where(and(eq(goals.projectId, project!.id), eq(goals.title, title)));
  return goal;
}

const jobsOf = (goalId: string, status: "pending" | "in_progress" | "done") =>
  db
    .select()
    .from(tasks)
    .where(and(eq(tasks.goalId, goalId), eq(tasks.status, status)));

const ready = (who: Actor, projectId: string) =>
  server.as(who).get(`/api/v1/tasks/ready?project_id=${projectId}`);

/** An Inbox item an agent proposed for Alice. */
const proposed = (title: string) =>
  h.seedEntry(db, {
    workspaceId: wsA,
    trust: "proposed",
    title,
    body: "b",
    authorKind: "agent",
    author: "mcp/claude.ai",
    onBehalfOf: "alice",
  });

/** The Keeper's standing goal is a draft with exactly one waiting job in its lane and lock. */
async function expectOneDraftJob(title: string, lane: string, lock: string) {
  const goal = await standing(title);
  expect(goal).toMatchObject({ status: "draft" });
  const jobs = await jobsOf(goal!.id, "pending");
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({ lane, files: [lock] });
}

const SECRETARY = "Secretary: triage the Inbox";
const LIBRARIAN = "Librarian: file into Long-term memory";

/** Captures `n` Inbox items as `who`, one after another. */
async function captureMany(who: Actor, n: number, prefix: string) {
  for (let i = 0; i < n; i++) {
    expect((await capture(who, `${prefix} ${i + 1}`)).status).toBe(201);
  }
}

describe("a few new Inbox items make the Secretary ask to run", () => {
  it("four captures queue nothing; the fifth makes the Keepers project and one waiting job", async () => {
    await captureMany(aliceAgent, 4, "School note");
    expect(await keepersProject(wsA)).toBeUndefined();
    await capture(aliceAgent, "Kids' school starts at 8");
    const project = await keepersProject(wsA);
    expect(project).toMatchObject({ name: "Keepers" });
    await expectOneDraftJob(SECRETARY, "secretary", "sky-brain:inbox");
    // Ask me: the job waits for the person's Approve, so nothing is ready yet.
    const goal = await standing(SECRETARY);
    const [job] = await jobsOf(goal!.id, "pending");
    expect(job!.approvedHash).toBeNull();
    expect((await ready(aliceAgent, project!.id)).body.tasks).toHaveLength(0);
  });

  it("more captures while the job waits queue nothing more", async () => {
    await captureMany(aliceAgent, 5, "Dentist");
    const goal = await standing(SECRETARY);
    expect(await jobsOf(goal!.id, "pending")).toHaveLength(1);
  });

  it("only the person approves a waiting job; then it is ready", async () => {
    const goal = await standing(SECRETARY);
    const [job] = await jobsOf(goal!.id, "pending");
    const path = `/api/v1/keepers/jobs/${job!.id}/approve`;
    expect((await server.as(aliceAgent).post(path, {})).status).toBe(403);
    expect((await server.as(bob).post(path, {})).status).toBe(404);
    expect((await server.as(alice).post(path, {})).status).toBe(200);
    expect(await standing(SECRETARY)).toMatchObject({ status: "approved" });
    const project = await keepersProject(wsA);
    const list = (await ready(aliceAgent, project!.id)).body.tasks;
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Triage the new Inbox items");
  });

  it("the Secretary's own captures while it holds the job queue nothing", async () => {
    const goal = await standing(SECRETARY);
    const [job] = await jobsOf(goal!.id, "pending");
    const claim = await server
      .as(aliceAgent)
      .post(`/api/v1/tasks/${job!.id}/claim`, {});
    expect(claim.status).toBe(200);
    for (let i = 0; i < 5; i++) {
      await capture(aliceAgent, `Inbox summary ${i}`, {
        kind: "observation",
        refs: [`task:${job!.id}`],
      });
    }
    expect(await jobsOf(goal!.id, "pending")).toHaveLength(0);
    // Another app's captures are new work, but the Secretary asks once a day (D72): nothing yet.
    await captureMany(appAgent("mcp/codex"), 5, "Book the car service");
    expect(await jobsOf(goal!.id, "pending")).toHaveLength(0);
    // A day later the next capture makes one more job, waiting for Approve.
    clock = new Date(+clock + 20 * 3_600_000);
    await capture(appAgent("mcp/codex"), "Pay the car service");
    const waiting = await jobsOf(goal!.id, "pending");
    expect(waiting).toHaveLength(1);
    expect(waiting[0]!.approvedHash).toBeNull();
  });

  it("a rejected Secretary queues nothing, and no new standing goal appears", async () => {
    const goal = await standing(SECRETARY);
    await server.as(alice).post(`/api/v1/goals/${goal!.id}/cancel`, {});
    await db.delete(tasks).where(eq(tasks.goalId, goal!.id));
    await captureMany(appAgent("mcp/codex"), 6, "Renew the passport");
    expect(await jobsOf(goal!.id, "pending")).toHaveLength(0);
    const fresh = await standing(SECRETARY);
    expect(fresh!.id).toBe(goal!.id);
  });

  it("another person's brain gets no Keepers project from Alice's captures", async () => {
    const all = await db
      .select({ ws: projects.workspaceId })
      .from(projects)
      .where(eq(projects.slug, "keepers"));
    expect(all).toEqual([{ ws: wsA }]);
  });
});

describe("keeping items in Long-term memory queues the Librarian", () => {
  it("an approval with save_to a Long-term notebook queues one Librarian job", async () => {
    const [notebook] = await db
      .select({ id: memories.id })
      .from(memories)
      .where(and(eq(memories.workspaceId, wsA), eq(memories.layer, "long")));
    const e = await proposed("Swim class is on Sundays");
    const asked = await server.as(aliceAgent).post("/api/v1/approvals", {
      items: [
        {
          kind: "entry",
          id: e.id,
          save_to: notebook!.id,
          memory_type: "semantic",
        },
      ],
      reason: "Triage",
    });
    expect(asked.status).toBe(201);
    const done = await server
      .as(alice)
      .post(`/api/v1/approvals/${asked.body.approval.id}/approve`, {});
    expect(done.status).toBe(200);
    await expectOneDraftJob(LIBRARIAN, "librarian", "sky-brain:long-term");
  });

  it("an approval that keeps nothing elsewhere queues no Librarian job", async () => {
    const goal = await standing(LIBRARIAN);
    await db.delete(tasks).where(eq(tasks.goalId, goal!.id));
    const e = await proposed("Stays in the Inbox");
    const asked = await server.as(aliceAgent).post("/api/v1/approvals", {
      items: [{ kind: "entry", id: e.id }],
      reason: "Keep",
    });
    await server
      .as(alice)
      .post(`/api/v1/approvals/${asked.body.approval.id}/approve`, {});
    expect(await jobsOf(goal!.id, "pending")).toHaveLength(0);
  });
});

describe("a done goal: archive and send to Long-term memory", () => {
  let doneGoal: string;
  let openGoal: string;

  beforeAll(async () => {
    doneGoal = (
      await seedGoal(db, {
        workspaceId: wsA,
        projectId: workProject,
        title: "Ship the release",
        status: "approved",
        approvedBy: "alice",
        author: "alice",
      })
    ).id;
    await seedTask(db, { goalId: doneGoal, status: "done", files: ["a.ts"] });
    openGoal = (
      await seedGoal(db, {
        workspaceId: wsA,
        projectId: workProject,
        status: "approved",
        approvedBy: "alice",
        author: "alice",
      })
    ).id;
    await seedTask(db, { goalId: openGoal, files: ["b.ts"] });
  });

  it("only a person archives; archive and unarchive set and clear archived_at", async () => {
    const agent = await server
      .as(aliceAgent)
      .post(`/api/v1/goals/${doneGoal}/archive`, {});
    expect(agent.status).toBe(403);
    const res = await server
      .as(alice)
      .post(`/api/v1/goals/${doneGoal}/archive`, {});
    expect(res.status).toBe(200);
    expect(res.body.goal.archived_at).toBe(clock.toISOString());
    const again = await server
      .as(alice)
      .post(`/api/v1/goals/${doneGoal}/archive`, {});
    expect(again.status).toBe(409);
    const back = await server
      .as(alice)
      .post(`/api/v1/goals/${doneGoal}/unarchive`, {});
    expect(back.status).toBe(200);
    expect(back.body.goal.archived_at).toBeNull();
  });

  it("another person cannot archive Alice's goal", async () => {
    const res = await server
      .as(bob)
      .post(`/api/v1/goals/${doneGoal}/archive`, {});
    expect(res.status).toBe(404);
  });

  it("send to long-term queues the Librarian's file-goal job and turns the Librarian on", async () => {
    const agent = await server
      .as(aliceAgent)
      .post(`/api/v1/goals/${doneGoal}/send-to-long-term`, {});
    expect(agent.status).toBe(403);
    const res = await server
      .as(alice)
      .post(`/api/v1/goals/${doneGoal}/send-to-long-term`, {});
    expect(res.status).toBe(200);
    expect(res.body.keeper_job).toMatchObject({ queued: true });
    const goal = await standing(LIBRARIAN);
    expect(goal).toMatchObject({ status: "approved", approvedBy: "alice" });
    const [job] = await jobsOf(goal!.id, "pending");
    expect(job!.contextRefs).toEqual([`goal:${doneGoal}`]);
    expect(job!.body).toContain(doneGoal);
    expect(job!.approvedHash).toBe(job!.textHash);
    const twice = await server
      .as(alice)
      .post(`/api/v1/goals/${doneGoal}/send-to-long-term`, {});
    expect(twice.body.keeper_job).toMatchObject({
      queued: false,
      reason: "already_waiting",
    });
  });

  it("a goal with work left, or a Keeper's own goal, is refused", async () => {
    const open = await server
      .as(alice)
      .post(`/api/v1/goals/${openGoal}/send-to-long-term`, {});
    expect(open.status).toBe(409);
    const own = await standing(LIBRARIAN);
    const keeper = await server
      .as(alice)
      .post(`/api/v1/goals/${own!.id}/send-to-long-term`, {});
    expect(keeper.status).toBe(409);
  });
});
