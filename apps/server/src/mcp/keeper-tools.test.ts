// The Keeper schedule tools (D81) end to end with real OAuth tokens: an agent reads its person's
// Keepers as the Schedules page shows them; another person's brain is 404.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { callTool, toolNames } from "./test/flow.ts";
import { startWithPeople } from "./test/people.ts";

let mcp: Awaited<ReturnType<typeof startWithPeople>>;

beforeAll(async () => {
  mcp = await startWithPeople(["ann", "bob"]);
}, 60_000);

afterAll(async () => {
  await mcp?.close();
});

async function run(who: string, name: string, args: Record<string, unknown>) {
  const res = await callTool(mcp.server, mcp.tokens[who]!, name, args);
  expect(res.status).toBe(200);
  return res;
}

async function ownWorkspace(who: string): Promise<string> {
  const me = await run(who, "whoami", {});
  return me.body.workspaces[0].id;
}

describe("list_keeper_schedules (D81)", () => {
  it("is listed as a read-only tool", async () => {
    const names = await toolNames(mcp.server, mcp.tokens.ann!);
    expect(names).toContain("list_keeper_schedules");
  });

  it("lists the four Keepers of the person's brain with mode, schedule and runs", async () => {
    const ws = await ownWorkspace("ann");
    const res = await run("ann", "list_keeper_schedules", {
      workspace_id: ws,
    });
    expect(res.isError).toBe(false);
    expect(res.body).toMatchObject({
      workspace_id: ws,
      time_zone: "UTC",
      heartbeat_at: null,
    });
    const keepers = res.body.keepers as {
      keeper: string;
      mode: string;
      schedule_text: string;
      last_run_at: string | null;
      next_run_at: string | null;
    }[];
    expect(keepers.map((k) => k.keeper)).toEqual([
      "secretary",
      "librarian",
      "coach",
      "consolidator",
    ]);
    const secretary = keepers[0]!;
    expect(secretary).toMatchObject({ mode: "ask", last_run_at: null });
    expect(secretary.schedule_text).toMatch(/08:00/);
    expect(secretary.next_run_at).not.toBeNull();
    // The Librarian only runs when there is work: no next slot.
    expect(keepers[1]!.next_run_at).toBeNull();
  });

  it("defaults to the connection's brain", async () => {
    const res = await run("ann", "list_keeper_schedules", {});
    expect(res.isError).toBe(false);
    expect(res.body.workspace_id).toBe(await ownWorkspace("ann"));
  });

  it("refuses another person's brain with 404 (hard rule 4)", async () => {
    const res = await run("bob", "list_keeper_schedules", {
      workspace_id: await ownWorkspace("ann"),
    });
    expect(res.isError).toBe(true);
    expect(res.body.status).toBe(404);
  });
});

describe("propose_keeper_change (D81)", () => {
  it("returns a proposal the agent asks about with request_approval; nothing changes yet", async () => {
    const proposed = await run("ann", "propose_keeper_change", {
      keeper: "consolidator",
      schedule: { kind: "daily", every_hours: 1, at: "04:00", days: [] },
    });
    expect(proposed.isError).toBe(false);
    const { proposal } = proposed.body;
    expect(proposal).toMatchObject({
      keeper: "consolidator",
      status: "proposed",
      title: "Consolidator: Schedule: Daily at 03:00 → Daily at 04:00",
    });
    const asked = await run("ann", "request_approval", {
      items: [{ kind: "keeper_change", id: proposal.id }],
      reason: "Move the nightly run after the backup",
    });
    expect(asked.isError).toBe(false);
    const listed = await run("ann", "list_keeper_schedules", {});
    const consolidator = listed.body.keepers.find(
      (k: { keeper: string }) => k.keeper === "consolidator",
    );
    expect(consolidator.schedule.at).toBe("03:00");
  });

  it("refuses an empty change, and another person's brain with 404", async () => {
    const empty = await run("ann", "propose_keeper_change", {
      keeper: "coach",
    });
    expect(empty.isError).toBe(true);
    expect(empty.body.status).toBe(400);
    const intruder = await run("bob", "propose_keeper_change", {
      workspace_id: await ownWorkspace("ann"),
      keeper: "coach",
      mode: "off",
    });
    expect(intruder.isError).toBe(true);
    expect(intruder.body.status).toBe(404);
  });
});
