// Keeper modes, schedules and the heartbeat (D65): the Schedules page reads and changes each
// Keeper (people only, one brain at a time), the routine's check-in (a few times a day, D68) queues what is due,
// a finished goal wakes the Coach and the Librarian, and pushes stay within 3 a day.
import type { Actor } from "@sky-brain/shared/actor";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { goals, projects, tasks } from "@sky-brain/db/schema";
import {
  pushAsk,
  setKeeperNotify,
} from "@sky-brain/board/keepers/keeper-settings";
import { alice, aliceAgent, bob } from "../testing/two-brains.ts";
import {
  closeKeeperWorld,
  keeperWorld,
  type KeeperWorld,
} from "../testing/keeper-world.ts";
import type { Db, TestServer } from "../testing/harness.ts";
import { seedGoal, seedTask } from "../testing/task-seeds.ts";

let clock = new Date("2026-12-01T09:00:00Z");
let w: KeeperWorld | undefined;
let wsA: string;
let wsB: string;
let db: Db;
let server: TestServer;
let workProject: string;

beforeAll(async () => {
  w = await keeperWorld(() => clock);
  ({ db, server, wsA, wsB, workProject } = w);
}, 60_000);
afterAll(() => closeKeeperWorld(w));

const keepers = (who: Actor, ws = wsA) =>
  server.as(who).get(`/api/v1/keepers?workspace_id=${ws}`);
const save = (who: Actor, slug: string, body: unknown) =>
  server.as(who).post(`/api/v1/keepers/${slug}?workspace_id=${wsA}`, body);
const beat = (who: Actor, ws = wsA) =>
  server.as(who).post("/api/v1/keepers/heartbeat", { workspace_id: ws });

type View = { keepers: { keeper: string; waiting: { task_id: string }[] }[] };
const keeperIn = (body: View, slug: string) =>
  body.keepers.find((k) => k.keeper === slug)!;

async function jobs(lane: string) {
  return db
    .select()
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(projects.slug, "keepers"),
        eq(tasks.lane, lane),
        eq(tasks.status, "pending"),
      ),
    )
    .then((rows) => rows.map((r) => r.tasks));
}

describe("the Schedules page", () => {
  it("shows the four Keepers on their defaults, in Ask me mode", async () => {
    const res = await keepers(alice);
    expect(res.status).toBe(200);
    expect(res.body.heartbeat_at).toBeNull();
    expect(res.body.time_zone).toBe("UTC");
    expect(
      res.body.keepers.map(
        (k: { keeper: string; mode: string; schedule_text: string }) => [
          k.keeper,
          k.mode,
          k.schedule_text,
        ],
      ),
    ).toEqual([
      ["secretary", "ask", "Daily at 08:00"],
      ["librarian", "ask", "Only when there is work"],
      ["coach", "ask", "Sun at 18:00"],
      ["consolidator", "ask", "Daily at 03:00"],
    ]);
  });

  it("another person cannot read or change Alice's Keepers", async () => {
    expect((await keepers(bob)).status).toBe(404);
    expect((await save(bob, "coach", { mode: "off" })).status).toBe(404);
    // Bob's own brain is his to read.
    expect((await keepers(bob, wsB)).status).toBe(200);
  });

  it("only a person changes a Keeper; a bad schedule or Keeper is refused", async () => {
    expect((await save(aliceAgent, "coach", { mode: "off" })).status).toBe(403);
    const bad = await save(alice, "coach", {
      schedule: { kind: "weekly", every_hours: 1, at: "18:00", days: [] },
    });
    expect(bad.status).toBe(400);
    expect((await save(alice, "janitor", { mode: "off" })).status).toBe(404);
    const zone = await server.as(aliceAgent).post("/api/v1/keepers/time-zone", {
      workspace_id: wsA,
      time_zone: "UTC",
    });
    expect(zone.status).toBe(403);
  });

  it("On its own turns the Keeper's standing goal on for the person", async () => {
    const res = await save(alice, "librarian", { mode: "auto" });
    expect(res.status).toBe(200);
    expect(keeperIn(res.body, "librarian")).toMatchObject({ mode: "auto" });
    const [goal] = await db
      .select()
      .from(goals)
      .where(eq(goals.title, "Librarian: file into Long-term memory"));
    expect(goal).toMatchObject({ status: "approved", approvedBy: "alice" });
  });
});

describe("a finished goal wakes the Coach and the Librarian", () => {
  async function finishGoal(title: string) {
    const goal = await seedGoal(db, {
      workspaceId: wsA,
      projectId: workProject,
      title,
      status: "approved",
      approvedBy: "alice",
      author: "alice",
    });
    const task = await seedTask(db, {
      goalId: goal.id,
      files: [`${title}.ts`],
    });
    const claim = await server
      .as(aliceAgent)
      .post(`/api/v1/tasks/${task.id}/claim`, {});
    expect(claim.status).toBe(200);
    const done = await server
      .as(aliceAgent)
      .post(`/api/v1/tasks/${task.id}/done`, {
        claim_seq: claim.body.lease.claim_seq,
        proof: { summary: "Done." },
      });
    expect(done.status).toBe(200);
    return goal.id;
  }

  it("Ask me: the Coach's debrief waits; On its own: the Librarian's job is ready", async () => {
    const id = await finishGoal("Ship the release");
    const [debrief] = await jobs("coach");
    expect(debrief).toMatchObject({
      contextRefs: [`goal:${id}`],
      approvedHash: null,
    });
    const filed = (await jobs("librarian")).find((t) =>
      t.contextRefs.includes(`goal:${id}`),
    );
    expect(filed!.approvedHash).toBe(filed!.textHash);
  });

  it("an Off Keeper gets no job", async () => {
    await save(alice, "coach", { mode: "off" });
    const before = (await jobs("coach")).length;
    await finishGoal("Plan the trip");
    expect(await jobs("coach")).toHaveLength(before);
    await save(alice, "coach", { mode: "ask" });
  });

  it("Skip removes a waiting job; only a person skips", async () => {
    const [debrief] = await jobs("coach");
    const path = `/api/v1/keepers/jobs/${debrief!.id}/skip`;
    expect((await server.as(aliceAgent).post(path, {})).status).toBe(403);
    expect((await server.as(bob).post(path, {})).status).toBe(404);
    const res = await server.as(alice).post(path, {});
    expect(res.status).toBe(200);
    expect(keeperIn(res.body, "coach").waiting).toHaveLength(0);
    expect((await server.as(alice).post(path, {})).status).toBe(404);
  });
});

describe("the heartbeat", () => {
  it("queues a due slot once, in the person's time zone", async () => {
    const zone = await server.as(alice).post("/api/v1/keepers/time-zone", {
      workspace_id: wsA,
      time_zone: "Asia/Jerusalem",
    });
    expect(zone.status).toBe(200);
    // 07:50 in Jerusalem, the first check-in: the Consolidator's 03:00 slot, almost 5 hours ago,
    // is still due (D68: a first check-in looks back 12 hours).
    clock = new Date("2026-12-02T05:50:00Z");
    const res = await beat(aliceAgent);
    expect(res.status).toBe(200);
    expect(res.body.queued).toEqual([
      expect.objectContaining({ keeper: "consolidator", asks: true }),
    ]);
    expect(res.body.waiting_for_you).toBeGreaterThan(0);
    const again = await beat(aliceAgent);
    expect(again.body.queued).toEqual([]);
    expect((await keepers(alice)).body.heartbeat_at).toBe(clock.toISOString());
  });

  it("lists the approved jobs the routine may claim", async () => {
    const res = await beat(aliceAgent);
    const ready = res.body.ready.map((j: { keeper: string }) => j.keeper);
    expect(ready).toContain("librarian");
    expect(ready).not.toContain("consolidator");
  });

  it("a paused Keeper's slot queues nothing", async () => {
    await save(alice, "consolidator", { paused: true });
    for (const t of await jobs("consolidator")) {
      await server.as(alice).post(`/api/v1/keepers/jobs/${t.id}/skip`, {});
    }
    clock = new Date("2026-12-03T01:20:00Z");
    expect((await beat(aliceAgent)).body.queued).toEqual([]);
    await save(alice, "consolidator", { paused: false });
  });

  it("an Inbox item waiting a day makes the Secretary ask, even below five", async () => {
    clock = new Date("2026-12-03T10:00:00Z");
    await server.as(aliceAgent).post("/api/v1/entries", {
      workspace_id: wsA,
      kind: "fact",
      title: "Call the plumber",
      body: "Call the plumber.",
      summary: "Call the plumber",
    });
    expect(await jobs("secretary")).toHaveLength(0);
    clock = new Date("2026-12-04T10:30:00Z");
    const res = await beat(aliceAgent);
    expect(res.body.queued).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ keeper: "secretary" }),
      ]),
    );
  });

  it("the Secretary asks once a day: later check-ins that day queue no second card (D72)", async () => {
    // The job from the last test was skipped, so nothing waits; a new item waits a day.
    await db.delete(tasks).where(eq(tasks.lane, "secretary"));
    clock = new Date("2026-12-08T11:00:00Z");
    await server.as(aliceAgent).post("/api/v1/entries", {
      workspace_id: wsA,
      kind: "fact",
      title: "Water the plants",
      body: "Water the plants.",
      summary: "Water the plants",
    });
    const before = (await jobs("secretary")).length;
    clock = new Date("2026-12-09T13:05:00Z");
    expect((await beat(aliceAgent)).body.queued).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ keeper: "secretary" }),
      ]),
    );
    const first = await jobs("secretary");
    expect(first.length).toBe(before + 1);
    // It runs and finishes; more items wait, and the next check-in is within the day: no job.
    await db
      .update(tasks)
      .set({ status: "done" })
      .where(eq(tasks.lane, "secretary"));
    await server.as(aliceAgent).post("/api/v1/entries", {
      workspace_id: wsA,
      kind: "fact",
      title: "Buy bread",
      body: "Buy bread.",
      summary: "Buy bread",
    });
    clock = new Date("2026-12-10T08:05:00Z");
    expect((await beat(aliceAgent)).body.queued).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ keeper: "secretary" }),
      ]),
    );
    expect(await jobs("secretary")).toHaveLength(0);
  });

  it("checks in only to a brain the caller's person belongs to", async () => {
    expect((await beat(aliceAgent, wsB)).status).toBe(404);
  });
});

describe("pushes when a Keeper asks", () => {
  it("at most 3 a day, and none in quiet hours", async () => {
    const sent: string[] = [];
    setKeeperNotify((_db, userId) => {
      sent.push(userId);
      return Promise.resolve();
    });
    try {
      const noon = new Date("2026-12-05T10:00:00Z"); // 12:00 in Jerusalem
      const results = [];
      for (let i = 0; i < 4; i++)
        results.push(await pushAsk(db, wsA, "alice", noon));
      expect(results).toEqual([true, true, true, false]);
      const night = new Date("2026-12-06T21:00:00Z"); // 23:00 in Jerusalem
      expect(await pushAsk(db, wsA, "alice", night)).toBe(false);
      expect(sent).toEqual(["alice", "alice", "alice"]);
    } finally {
      setKeeperNotify(null);
    }
  });
});
