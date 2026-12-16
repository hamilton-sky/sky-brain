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
