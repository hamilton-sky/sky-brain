// Workspace invites: only owners manage them, other workspaces stay hidden, and cancelled
// invitations cannot grant access at sign-in.
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog, members } from "@sky-brain/db/schema";
import type { InviteEmail } from "../email/invite-email.ts";
import {
  closeTestDb,
  createTestDb,
  seedWorkspace,
  startTestServer,
  type Db,
  type TestServer,
} from "../testing/harness.ts";
import { onSignIn } from "../auth/on-sign-in.ts";

let db: Db;
let server: TestServer;
let mailServer: TestServer;
let workspaceId: string;
let otherWorkspaceId: string;
const deliveries: InviteEmail[] = [];

const human = (user_id: string) => ({ kind: "human" as const, user_id });
const agent = (on_behalf_of: string) => ({
  kind: "agent" as const,
  agent_id: "mcp/claude.ai",
  on_behalf_of,
});

beforeAll(async () => {
  db = await createTestDb();
  server = await startTestServer({ db });
  mailServer = await startTestServer({
    db,
    publicUrl: "https://brain.example",
    sendInviteEmail: (message) =>
      Promise.resolve().then(() => {
        deliveries.push(message);
      }),
  });
  workspaceId = (
    await seedWorkspace(db, {
      name: "Shared",
      members: [
        { userId: "ann", role: "owner" },
        { userId: "ed", role: "editor" },
        { userId: "vic", role: "viewer" },
      ],
    })
  ).id;
  otherWorkspaceId = (
    await seedWorkspace(db, {
      name: "Other",
      members: [{ userId: "bob", role: "owner" }],
    })
  ).id;
}, 60_000);

afterAll(async () => {
  if (server) await server.close();
  if (mailServer) await mailServer.close();
  if (db) await closeTestDb(db);
});

describe("workspace invites", () => {
  it("lets an owner invite, list and cancel; the cancelled invite grants no access", async () => {
    const created = await server.as(human("ann")).post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "  New.Person@Example.com ",
      role: "editor",
    });
    expect(created.status).toBe(201);
    expect(created.body.invite.email).toBe("new.person@example.com");
    expect(created.body.invite.role).toBe("editor");
    expect(created.body.email_sent).toBe(false);

    const listed = await server
      .as(human("ann"))
      .get(`/api/v1/invites?workspace_id=${workspaceId}`);
    expect(listed.body.invites).toHaveLength(1);
    expect(listed.body.invites[0].id).toBe(created.body.invite.id);

    const duplicate = await server.as(human("ann")).post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "new.person@example.com",
      role: "viewer",
    });
    expect(duplicate.status).toBe(409);

    const cancelled = await server
      .as(human("ann"))
      .post(`/api/v1/invites/${created.body.invite.id}/revoke`, {});
    expect(cancelled.status).toBe(200);
    await onSignIn(db, {
      userId: "new-person",
      email: "new.person@example.com",
    });
    const membership = await db
      .select()
      .from(members)
      .where(eq(members.workspaceId, workspaceId));
    expect(membership.map((m) => m.userId)).not.toContain("new-person");

    const reopened = await server.as(human("ann")).post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "new.person@example.com",
      role: "viewer",
    });
    expect(reopened.status).toBe(201);
    expect(reopened.body.invite.role).toBe("viewer");
  });

  it("emails a created invite and lets the owner retry delivery", async () => {
    deliveries.length = 0;
    const created = await mailServer.as(human("ann")).post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "email@example.com",
      role: "viewer",
    });
    expect(created.status).toBe(201);
    expect(created.body.email_sent).toBe(true);
    expect(created.body.invite.email_sent_at).toBeTruthy();
    expect(deliveries[0]).toMatchObject({
      to: "email@example.com",
      workspaceName: "Shared",
      role: "viewer",
      signInUrl: "https://brain.example/sign-in",
    });

    const resent = await mailServer
      .as(human("ann"))
      .post(`/api/v1/invites/${created.body.invite.id}/send-email`, {});
    expect(resent.status).toBe(200);
    expect(resent.body.email_sent).toBe(true);
    expect(
      (
        await mailServer
          .as(human("ed"))
          .post(`/api/v1/invites/${created.body.invite.id}/send-email`, {})
      ).status,
    ).toBe(403);
    expect(deliveries).toHaveLength(2);
    expect(deliveries[1]!.idempotencyKey).not.toBe(
      deliveries[0]!.idempotencyKey,
    );
  });

  it("limits invite management to human owners and hides other workspaces", async () => {
    const body = {
      workspace_id: workspaceId,
      email: "someone@example.com",
      role: "viewer",
    };
    expect(
      (await server.as(agent("ann")).post("/api/v1/invites", body)).status,
    ).toBe(403);
    expect(
      (await server.as(human("ed")).post("/api/v1/invites", body)).status,
    ).toBe(403);
    expect(
      (await server.as(human("vic")).post("/api/v1/invites", body)).status,
    ).toBe(403);
    expect(
      (
        await server.as(human("ann")).post("/api/v1/invites", {
          ...body,
          workspace_id: otherWorkspaceId,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await server
          .as(human("ed"))
          .get(`/api/v1/invites?workspace_id=${workspaceId}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await server
          .as(human("ann"))
          .get(`/api/v1/invites?workspace_id=${otherWorkspaceId}`)
      ).status,
    ).toBe(404);
  });

  it("records invite changes in the workspace audit log", async () => {
    const created = await server.as(human("ann")).post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "audit@example.com",
      role: "viewer",
    });
    await server
      .as(human("ann"))
      .post(`/api/v1/invites/${created.body.invite.id}/revoke`, {});
    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, created.body.invite.id));
    expect(rows.map((row) => row.action)).toEqual([
      "invite.create",
      "invite.revoke",
    ]);
    expect(JSON.stringify(rows)).not.toContain("audit@example.com");
  });
});
