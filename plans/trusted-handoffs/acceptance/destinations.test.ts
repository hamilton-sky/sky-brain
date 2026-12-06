import { afterAll, beforeAll, expect, it } from "vitest";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../../../apps/server/src/testing/auth-harness.ts";
import {
  callTool,
  callWhoami,
  CIMD_DOCUMENTS,
  signInAndGetToken,
} from "../../../apps/server/src/mcp/test/flow.ts";
import * as h from "../../../apps/server/src/testing/harness.ts";

let db: h.Db;
let server: h.TestServer;
let auth: AuthTestServer;

beforeAll(async () => {
  db = await h.createTestDb();
  server = await h.startTestServer({ db });
  auth = await startAuthTestServer({ db, cimdDocuments: CIMD_DOCUMENTS });
});
afterAll(async () => {
  await auth?.close();
  await server?.close();
  if (db) await h.closeTestDb(db);
});

// Use the database row’s identity field when building the list of save destinations.
// Fix the single-identity fallback in capture. Cover the picker for editors with one and several allowed identities.
it.each([1, 2])(
  "an editor with %i allowed identities can choose an allowed save destination",
  async (count) => {
    const ownerId = `owner-${count}`;
    const account = {
      subjectId: `editor-${count}`,
      email: `editor-${count}@example.test`,
    };
    const { id: workspaceId } = await h.seedWorkspace(db, {
      name: `Notebook team ${count}`,
      members: [{ userId: ownerId, role: "owner" }],
    });
    const owner = server.as({ kind: "human", user_id: ownerId });
    const identityIds: string[] = [];
    const notebooks: string[] = [];
    for (const slug of ["alpha", "beta"].slice(0, count)) {
      const identity = await owner.post("/api/v1/agents/hats", {
        name: slug,
        slug,
      });
      expect(identity.status).toBe(201);
      identityIds.push(identity.body.hat.id);
      const notebook = await owner.post("/api/v1/memories", {
        layer: "long",
        name: slug,
        identity_id: identity.body.hat.id,
      });
      expect(notebook.status).toBe(201);
      notebooks.push(notebook.body.memory.id);
    }
    // Grant the role and identities from the invitation after explicit acceptance.
    const invitation = await owner.post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: account.email,
      role: "editor",
      identity_ids: identityIds,
    });
    expect(invitation.status).toBe(201);
    const { browser } = await signInAndGetToken(auth, { account });
    const accepted = await browser.request(`/api/v1/me/invites/${invitation.body.invite.id}/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(accepted.status).toBe(200);
    const { accessToken } = await signInAndGetToken(auth, {
      account,
      chooseWorkspace: async () => workspaceId,
    });
    const me = await callWhoami(auth, accessToken);
    const shared = me.workspaces.filter(
      (workspace) => workspace.id === workspaceId,
    );
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatchObject({
      role: "editor",
      identity_ids: expect.arrayContaining(identityIds),
    });
    const editorId = me.user_id;
    const editor = server.as({ kind: "human", user_id: editorId });
    const agent = server.as({
      kind: "agent",
      agent_id: "mcp/claude.ai",
      on_behalf_of: editorId,
    });
    const capture = await agent.post("/api/v1/entries", {
      workspace_id: workspaceId,
      kind: "decision",
      title: "Review the export",
      summary: "Review before shipping",
      body: "The team reviews each export.",
      ...(count > 1 ? { identity_id: identityIds[0] } : {}),
    });
    expect(capture.status).toBe(201);
    const entryId = capture.body.entry.id;
    // Run the same access cases through REST and MCP where supported.
    for (const [route, tool, args] of [
      [`/api/v1/entries/${entryId}`, "get", { entry_id: entryId }],
      [
        `/api/v1/entries?q=export&workspace_id=${workspaceId}`,
        "search",
        { q: "export", workspace_id: workspaceId },
      ],
      [
        `/api/v1/entries/context?q=export&workspace_id=${workspaceId}`,
        "context",
        { q: "export", workspace_id: workspaceId },
      ],
    ] as const) {
      const rest = await agent.get(route);
      const mcp = await callTool(auth, accessToken, tool, args);
      expect(rest.status).toBe(200);
      expect(mcp.isError).toBe(false);
      expect(JSON.stringify(rest.body)).toContain(entryId);
      expect(JSON.stringify(mcp.body)).toContain(entryId);
    }
    const ask = await agent.post("/api/v1/approvals", {
      reason: "Keep the export decision",
      items: [{ kind: "entry", id: entryId }],
    });
    expect(ask.status).toBe(201);
    const path = `/api/v1/approvals/${ask.body.approval.id}`;
    const read = await editor.get(path);
    expect(read.status).toBe(200);
    expect(
      read.body.approval.targets.map((target: { id: string }) => target.id),
    ).toEqual(expect.arrayContaining(notebooks));
    const save = await editor.post(`${path}/approve`, {
      items: [{ id: entryId, action: "approve", save_to: notebooks[0] }],
    });
    expect(save.status).toBe(200);
    const saved = await editor.get(
      `/api/v1/entries/${save.body.approval.items[0].saved_as}`,
    );
    expect(saved.body.entry).toMatchObject({
      memory_id: notebooks[0],
      trust: "approved",
    });
  },
);
