// An agent proposes a Keeper change (D81): it changes nothing until the person approves it on an
// approval request. A yes applies it as the Schedules page would (On its own turns the Keeper
// on); a no, an expired request or a change made meanwhile leaves the settings as they are. A
// viewer, another brain and the agent itself cannot get further than they could on the page.
import type { Actor } from "@sky-brain/shared/actor";
import type { KeeperSettingsUpdate } from "@sky-brain/shared/keeper-schedule";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvalRequests,
  keeperProposals,
  members,
} from "@sky-brain/db/schema";
import {
  keepersProject,
  standingGoal,
} from "@sky-brain/board/keepers/keeper-jobs";
import { proposeKeeperChange } from "@sky-brain/board/keepers/keepers-use-cases";
import { keeperState } from "@sky-brain/board/keepers/keeper-settings";
import { alice, aliceAgent, bob } from "../testing/two-brains.ts";
import {
  closeKeeperWorld,
  keeperWorld,
  type KeeperWorld,
} from "../testing/keeper-world.ts";
import type { Db, TestServer } from "../testing/harness.ts";

let clock = new Date("2026-12-01T09:00:00Z");
let w: KeeperWorld | undefined;
let wsA: string;
let wsB: string;
let db: Db;
let server: TestServer;

const carol: Actor = { kind: "human", user_id: "carol" };
const carolAgent: Actor = {
  kind: "agent",
  agent_id: "mcp/claude.ai",
  on_behalf_of: "carol",
};

beforeAll(async () => {
  w = await keeperWorld(() => clock);
  ({ db, server, wsA, wsB } = w);
  await db
    .insert(members)
    .values({ workspaceId: wsA, userId: "carol", role: "viewer" });
}, 60_000);
afterAll(() => closeKeeperWorld(w));

const daily9 = {
  kind: "daily" as const,
  every_hours: 1,
  at: "09:00",
  days: [],
};

function propose(
  change: KeeperSettingsUpdate,
  who: Actor = aliceAgent,
  ws: string | undefined = wsA,
  keeper: "secretary" | "coach" = "secretary",
) {
  return proposeKeeperChange(db, { actor: who }, keeper, change, ws, clock);
}

// Each ask is two hours after the last, so no earlier request is still open.
async function ask(id: string, who: Actor = aliceAgent) {
  clock = new Date(clock.getTime() + 2 * 3_600_000);
  return server.as(who).post("/api/v1/approvals", {
    items: [{ kind: "keeper_change", id }],
    reason: "Run the Secretary an hour later",
  });
}

const decide = (requestId: string, id: string, action: "approve" | "reject") =>
  server.as(alice).post(`/api/v1/approvals/${requestId}/approve`, {
    items: [{ id, action }],
  });

const secretary = () => keeperState(db, wsA, "secretary");

async function proposalStatus(id: string) {
  const [row] = await db
    .select()
    .from(keeperProposals)
    .where(eq(keeperProposals.id, id));
  return row!.status;
}

describe("proposing a Keeper change (D81)", () => {
  it("changes nothing until the person approves; a yes applies it", async () => {
    const before = await secretary();
    const { proposal } = await propose({ schedule: daily9 });
    expect(proposal.title).toBe(
      "Secretary: Schedule: Daily at 08:00 → Daily at 09:00",
    );
    expect(await secretary()).toEqual(before);

    const asked = await ask(proposal.id);
    expect(asked.status).toBe(201);
    const request = asked.body.approval;
    expect(request.items[0]).toMatchObject({
      kind: "keeper_change",
      title: proposal.title,
      state: "proposed",
      changed: false,
    });
    // The agent cannot answer its own request, nor save on the Schedules page.
    expect(
      (
        await server
          .as(aliceAgent)
          .post(`/api/v1/approvals/${request.id}/approve`, {})
      ).status,
    ).toBe(403);
    expect(
      (
        await server
          .as(aliceAgent)
          .post(`/api/v1/keepers/secretary?workspace_id=${wsA}`, {
            schedule: daily9,
          })
      ).status,
    ).toBe(403);
    expect((await secretary()).schedule.at).toBe("08:00");

    const done = await decide(request.id, proposal.id, "approve");
    expect(done.status).toBe(200);
    expect(done.body.approval.items[0]).toMatchObject({
      outcome: "approved",
      // The record still reads as the person saw it, not "09:00 → 09:00".
      title: proposal.title,
    });
    expect((await secretary()).schedule).toMatchObject({
      kind: "daily",
      at: "09:00",
    });
    expect(await proposalStatus(proposal.id)).toBe("approved");
    // A decided proposal cannot be asked about again.
    expect((await ask(proposal.id)).status).toBe(409);
  });

  it("a yes to On its own turns the Keeper's standing goal on, as the page does", async () => {
    const { proposal } = await propose(
      { mode: "auto" },
      aliceAgent,
      wsA,
      "coach",
    );
    const request = (await ask(proposal.id)).body.approval;
    expect((await decide(request.id, proposal.id, "approve")).status).toBe(200);
    expect((await keeperState(db, wsA, "coach")).mode).toBe("auto");
    const standing = await standingGoal(
      db,
      await keepersProject(db, wsA),
      "coach",
    );
    expect(standing?.status).toBe("approved");
  });

  it("a no leaves the settings as they are", async () => {
    const { proposal } = await propose({ paused: true });
    const request = (await ask(proposal.id)).body.approval;
    const res = await decide(request.id, proposal.id, "reject");
    expect(res.status).toBe(200);
    expect(res.body.approval.items[0].outcome).toBe("rejected");
    expect((await secretary()).paused).toBe(false);
    expect(await proposalStatus(proposal.id)).toBe("rejected");
  });

  it("an expired request applies nothing", async () => {
    const { proposal } = await propose({ mode: "off" });
    const request = (await ask(proposal.id)).body.approval;
    await db
      .update(approvalRequests)
      .set({ expiresAt: new Date(0) })
      .where(eq(approvalRequests.id, request.id));
    expect((await decide(request.id, proposal.id, "approve")).status).toBe(410);
    expect((await secretary()).mode).toBe("ask");
    expect(await proposalStatus(proposal.id)).toBe("proposed");
  });

  it("a change on the Schedules page before the answer supersedes the request", async () => {
    const { proposal } = await propose({ mode: "off" });
    const request = (await ask(proposal.id)).body.approval;
    const saved = await server
      .as(alice)
      .post(`/api/v1/keepers/secretary?workspace_id=${wsA}`, { paused: true });
    expect(saved.status).toBe(200);
    const res = await decide(request.id, proposal.id, "approve");
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("superseded");
    expect(await secretary()).toMatchObject({ mode: "ask", paused: true });
    await server
      .as(alice)
      .post(`/api/v1/keepers/secretary?workspace_id=${wsA}`, { paused: false });
  });

  it("refuses two changes to one Keeper in one request", async () => {
    const first = await propose({ mode: "off" });
    const second = await propose({ paused: true });
    clock = new Date(clock.getTime() + 2 * 3_600_000);
    const res = await server.as(aliceAgent).post("/api/v1/approvals", {
      items: [
        { kind: "keeper_change", id: first.proposal.id },
        { kind: "keeper_change", id: second.proposal.id },
      ],
      reason: "Two Secretary changes",
    });
    expect(res.status).toBe(400);
    expect(res.body.error.field).toBe(`item:${second.proposal.id}`);
    // Different Keepers may share one request.
    const coach = await propose({ mode: "off" }, aliceAgent, wsA, "coach");
    clock = new Date(clock.getTime() + 2 * 3_600_000);
    const both = await server.as(aliceAgent).post("/api/v1/approvals", {
      items: [
        { kind: "keeper_change", id: first.proposal.id },
        { kind: "keeper_change", id: coach.proposal.id },
      ],
      reason: "Secretary and Coach off",
    });
    expect(both.status).toBe(201);
    const coachWas = await keeperState(db, wsA, "coach");
    const done = await server
      .as(alice)
      .post(`/api/v1/approvals/${both.body.approval.id}/approve`, {
        items: [
          { id: first.proposal.id, action: "approve" },
          { id: coach.proposal.id, action: "approve" },
        ],
      });
    expect(done.status).toBe(200);
    expect((await secretary()).mode).toBe("off");
    expect((await keeperState(db, wsA, "coach")).mode).toBe("off");
    for (const [slug, mode] of [
      ["secretary", "ask"],
      ["coach", coachWas.mode],
    ] as const) {
      await server
        .as(alice)
        .post(`/api/v1/keepers/${slug}?workspace_id=${wsA}`, { mode });
    }
  });

  it("refuses a change that changes nothing, a viewer and another brain", async () => {
    await expect(propose({ mode: "ask" })).rejects.toMatchObject({
      status: 409,
    });
    await expect(propose({ mode: "off" }, carolAgent)).rejects.toMatchObject({
      status: 403,
    });
    await expect(propose({ mode: "off" }, carol)).rejects.toMatchObject({
      status: 403,
    });
    await expect(propose({ mode: "off" }, bob, wsA)).rejects.toMatchObject({
      status: 404,
    });
    // Bob cannot ask about, or read, Alice's proposal.
    const { proposal } = await propose({ mode: "off" });
    expect((await ask(proposal.id, bob)).status).toBe(404);
    const theirs = await propose({ mode: "off" }, bob, wsB);
    expect((await ask(theirs.proposal.id)).status).toBe(404);
  });
});
