import { afterAll, beforeAll, expect, it } from "vitest";
import { projects } from "@sky-brain/db/schema";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import {
  CIMD_DOCUMENTS,
  SCOPE,
  callTool,
  callWhoami,
  decodeJwt,
  signInAndGetToken,
} from "./test/flow.ts";

let db: Db;
let server: AuthTestServer;

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({ db, cimdDocuments: CIMD_DOCUMENTS });
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await closeTestDb(db);
});

it("hands an approved decision and source from Claude to a fresh Codex client", async () => {
  const account = { subjectId: "handoff", email: "handoff@example.test" };
  const { accessToken, browser } = await signInAndGetToken(server, { account });
  const claude = await callWhoami(server, accessToken);
  const workspaceId = claude.workspaces[0]!.id;
  const [project] = await db
    .insert(projects)
    .values({ workspaceId, slug: "seeded-codegen", name: "Seeded codegen" })
    .returning({ id: projects.id });

  const tool = async (
    token: string,
    name: string,
    args: Record<string, unknown>,
  ) => {
    const response = await callTool(server, token, name, args);
    expect(response.status).toBe(200);
    expect(response.isError, JSON.stringify(response.body)).toBe(false);
    return response.body;
  };
  const approve = (path: string, body: unknown) =>
    browser.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  const title = "Codegen locale order";
  const summary =
    "Sort generated identifiers using a fixed locale for deterministic builds.";
  const reason = "Developer machines use different locale defaults.";
  const source = "https://example.test/seeded-codegen/decisions/locale";
  const { entry: decision } = await tool(accessToken, "capture", {
    kind: "decision",
    title,
    summary,
    body: `${summary} ${reason}`,
    refs: [source],
  });
  const conflictSource = "https://example.test/seeded-codegen/drafts/locale";
  const { entry: conflict } = await tool(accessToken, "capture", {
    kind: "decision",
    title,
    summary: "Use the machine default locale.",
    body: "Using the machine default locale simplifies configuration.",
    refs: [conflictSource],
  });
  expect(decision.trust).toBe("proposed");
  const { approval, next_step } = await tool(accessToken, "request_approval", {
    items: [{ kind: "entry", id: decision.id }],
    reason,
  });
  expect(approval).toMatchObject({
    status: "pending",
    url: `${server.url}/a/${approval.id}`,
  });
  expect(next_step).toContain(approval.url);
  const reviewed = await approve(`/api/v1/approvals/${approval.id}/approve`, {
    items: [{ id: decision.id, action: "approve" }],
  });
  expect(reviewed.status).toBe(200);
  expect(reviewed.body.approval.items[0].outcome).toBe("approved");

  const { goal } = await tool(accessToken, "propose_goal", {
    project_id: project!.id,
    title: "Stabilize generated identifiers",
    body: "Make builds deterministic.",
  });
  await tool(accessToken, "add_tasks", {
    goal_id: goal.id,
    tasks: [{ title, body: "Codegen locale order" }],
  });
  expect((await approve(`/api/v1/goals/${goal.id}/approve`, {})).status).toBe(
    200,
  );

  const redirectUri = "http://localhost:1455/auth/callback";
  const registration = await server
    .browser()
    .request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Codex fixture",
        redirect_uris: [redirectUri],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        scope: SCOPE,
      }),
    });
  expect(registration.status).toBe(201);
  const clientId = registration.body.client_id as string;
  const { accessToken: codexToken } = await signInAndGetToken(server, {
    account,
    clientId,
    redirectUri,
  });
  const codex = await callWhoami(server, codexToken);
  expect(decodeJwt(codexToken).azp).toBe(clientId);
  expect(decodeJwt(accessToken).azp).not.toBe(clientId);
  expect(codex.user_id).toBe(claude.user_id);
  expect(codex.agent?.agent_id).not.toBe(claude.agent?.agent_id);

  const { task } = await tool(codexToken, "next_task", {
    project_id: project!.id,
  });
  const claimed = await tool(codexToken, "claim_task", { task_id: task.id });
  expect(claimed.task.status).toBe("in_progress");
  const relevant = [
    expect.objectContaining({
      id: decision.id,
      trust: "approved",
      summary,
      author_kind: "agent",
      author: claude.agent?.agent_id,
      source: "agent",
    }),
    expect.objectContaining({ id: conflict.id, trust: "proposed" }),
  ];
  expect(claimed.context.relevant).toEqual(expect.arrayContaining(relevant));
  expect(claimed.context.text).toContain("proposed, unverified");
  const context = await tool(codexToken, "context", {
    q: title,
    workspace_id: workspaceId,
  });
  expect(context.context.relevant).toEqual(expect.arrayContaining(relevant));

  const approved = await tool(codexToken, "get", { entry_id: decision.id });
  expect(approved.entry).toMatchObject({
    trust: "approved",
    body: `${summary} ${reason}`,
    refs: [source],
    on_behalf_of: claude.user_id,
  });
  const unapproved = await tool(codexToken, "get", { entry_id: conflict.id });
  expect(unapproved.entry).toMatchObject({
    trust: "proposed",
    refs: [conflictSource],
  });
}, 30_000);
