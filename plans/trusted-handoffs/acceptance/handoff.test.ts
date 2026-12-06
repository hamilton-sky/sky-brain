import { afterAll, beforeAll, expect, it } from "vitest";
import * as h from "../../../apps/server/src/testing/harness.ts";
import {
  seedGoal,
  seedTask,
} from "../../../apps/server/src/testing/task-seeds.ts";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../../../apps/server/src/testing/auth-harness.ts";
import {
  callTool,
  callWhoami,
  cimdDocument,
  CIMD_DOCUMENTS,
  signInAndGetToken,
} from "../../../apps/server/src/mcp/test/flow.ts";

const clientId = "https://codex.example.test/oauth/client.json";
const redirectUri = "http://localhost:37000/callback";
const account = { subjectId: "export-owner", email: "owner@example.test" };
const source = "https://example.test/export/decisions/17";
let db: h.Db;
let server: AuthTestServer;
beforeAll(async () => {
  db = await h.createTestDb();
  server = await startAuthTestServer({
    db,
    cimdDocuments: {
      ...CIMD_DOCUMENTS,
      [clientId]: cimdDocument(clientId, "Codex fixture", [redirectUri]),
    },
  });
});
afterAll(async () => {
  await server?.close();
  if (db) await h.closeTestDb(db);
});

async function run(token: string, name: string, args: Record<string, unknown>) {
  const response = await callTool(server, token, name, args);
  expect(response.isError, JSON.stringify(response.body)).toBe(false);
  return response.body;
}

// Turn the walkthrough into an integration fixture with two client identities, an approved decision and a conflicting proposal.
// Let the requesting agent read the allowed outcome of each item after a mixed decision.
it("a fresh client claims the task and finds the approved decision and source, while the requester sees each outcome", async () => {
  const claude = await signInAndGetToken(server, { account });
  const who = await callWhoami(server, claude.accessToken);
  const workspaceId = who.workspaces[0]!.id;
  const project = await h.seedProject(db, {
    workspaceId,
    slug: "export",
    name: "Export",
  });
  const goal = await seedGoal(db, {
    workspaceId,
    projectId: project.id,
    status: "approved",
    approvedBy: who.user_id,
  });
  const task = await seedTask(db, {
    goalId: goal.id,
    title: "Export format",
    body: "Use the approved export format.",
  });
  const reason = "The printer reads CSV files offline.";
  async function capture(title: string, body: string, refs: string[]) {
    const result = await run(claude.accessToken, "capture", {
      kind: "decision",
      title,
      body,
      summary: body,
      refs,
    });
    return result.entry.id as string;
  }
  const csv = await capture("Export format CSV", reason, [source]);
  const xml = await capture(
    "Export format XML",
    "A competing proposal is to use XML.",
    [`entry:${csv}`],
  );
  const zip = await capture(
    "Compress files",
    "An optional compression step.",
    [],
  );
  const asked = await run(claude.accessToken, "request_approval", {
    reason: "Review the export choices",
    items: [csv, xml, zip].map((id) => ({ kind: "entry", id })),
  });
  const review = await claude.browser.request(
    `/api/v1/approvals/${asked.approval.id}/approve`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          { id: csv, action: "approve" },
          { id: xml, action: "skip" },
          { id: zip, action: "reject" },
        ],
      }),
    },
  );
  expect(review.status).toBe(200);

  const codex = await signInAndGetToken(server, {
    account,
    clientId,
    redirectUri,
  });
  const receiver = await callWhoami(server, codex.accessToken);
  expect(receiver.agent!.agent_id).not.toBe(who.agent!.agent_id);
  const claimed = await run(codex.accessToken, "claim_task", {
    task_id: task.id,
  });
  expect(claimed.task.status).toBe("in_progress");
  const context = await run(codex.accessToken, "context", {
    q: "export format",
  });
  for (const packet of [claimed.context, context.context]) {
    expect(packet.relevant).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: csv, trust: "approved" }),
        expect.objectContaining({ id: xml, trust: "proposed" }),
      ]),
    );
    expect(packet.text).toMatch(/unverified/i);
  }
  const got = await run(codex.accessToken, "get", { entry_id: csv });
  expect(got.entry).toMatchObject({
    trust: "approved",
    body: reason,
    refs: expect.arrayContaining([source]),
  });
  const status = await run(claude.accessToken, "approval_status", {
    id: asked.approval.id,
  });
  expect(status.approval.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: csv, outcome: "approved" }),
      expect.objectContaining({ id: xml, outcome: "skipped" }),
      expect.objectContaining({ id: zip, outcome: "rejected" }),
    ]),
  );
});
