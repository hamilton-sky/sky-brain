// Workspace invites: only owners manage them, other workspaces stay hidden, and cancelled
// invitations cannot be accepted.
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog, hats, members, user } from "@sky-brain/db/schema";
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

  it("shows identity and inviter details only to the verified recipient", async () => {
    await db.insert(user).values([
      { id: "ann", name: "Ann", email: "ann@example.com", emailVerified: true },
      {
        id: "invited",
        name: "Invited",
        email: "Invited@example.com",
        emailVerified: true,
      },
      {
        id: "unverified",
        name: "Unverified",
        email: "invited@example.com",
        emailVerified: false,
      },
    ]);
    const [identity] = await db
      .insert(hats)
      .values({ workspaceId, name: "Shared work", slug: "shared-work" })
      .returning();
    const created = await server.as(human("ann")).post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "invited@example.com",
      role: "viewer",
      identity_ids: [identity!.id],
    });
    expect(created.status).toBe(201);
    const id = created.body.invite.id;
    const listPath = "/api/v1/me/invites";
    const acceptPath = `${listPath}/${id}/accept`;
    const recipient = server.as(human("invited"));
    const agent = server.as({
      kind: "agent",
      agent_id: "helper",
      on_behalf_of: "invited",
    });
    for (const other of [
      server.as(human("ann")),
      server.as(human("unverified")),
    ]) {
      expect((await other.get(listPath)).body.invites).toEqual([]);
      expect((await other.post(acceptPath, {})).status).toBe(404);
    }
    expect((await agent.get(listPath)).status).toBe(403);
    expect((await agent.post(acceptPath, {})).status).toBe(403);

    expect((await recipient.get(listPath)).body.invites).toMatchObject([
      {
        id,
        workspace_id: workspaceId,
        workspace_name: "Shared",
        inviter_name: "Ann",
        identity_names: ["Shared work"],
      },
    ]);
    const owner = server.as(human("ann"));
    expect((await owner.post(`/api/v1/invites/${id}/revoke`, {})).status).toBe(
      200,
    );
    expect((await recipient.get(listPath)).body.invites).toEqual([]);
    expect((await recipient.post(acceptPath, {})).status).toBe(409);

    const reissued = await owner.post("/api/v1/invites", {
      workspace_id: workspaceId,
      email: "invited@example.com",
      role: "viewer",
      identity_ids: [identity!.id],
    });
    expect(reissued.status).toBe(201);
    expect(reissued.body.invite.id).not.toBe(id);
    expect((await recipient.post(acceptPath, {})).status).toBe(404);
    const reissuedPath = `${listPath}/${reissued.body.invite.id}/accept`;
    const membersPath = `/api/v1/members?workspace_id=${workspaceId}`;
    const selection = { headers: { "x-sky-brain-workspace": workspaceId } };
    const beforeJoin = await owner.request(membersPath, selection);
    expect(beforeJoin.status).toBe(200);
    expect(
      beforeJoin.body.members.map(
        (member: { user_id: string }) => member.user_id,
      ),
    ).not.toContain("invited");
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(await recipient.post(reissuedPath, {})).toMatchObject({
        status: 200,
        body: { workspace_id: workspaceId },
      });
    }
    const joined = await owner.request(membersPath, selection);
    expect(joined.status).toBe(200);
    expect(joined.body.members).toEqual([
      {
        user_id: "ann",
        name: "Ann",
        email: "ann@example.com",
        role: "owner",
        identity_names: null,
      },
      {
        user_id: "ed",
        name: null,
        email: null,
        role: "editor",
        identity_names: null,
      },
      {
        user_id: "invited",
        name: "Invited",
        email: "Invited@example.com",
        role: "viewer",
        identity_names: ["Shared work"],
      },
      {
        user_id: "vic",
        name: null,
        email: null,
        role: "viewer",
        identity_names: null,
      },
    ]);
    const [membership] = await db
      .select()
      .from(members)
      .where(eq(members.userId, "invited"));
    expect(membership).toMatchObject({
      workspaceId,
      role: "viewer",
      identityIds: [identity!.id],
    });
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
      (
        await server
          .as({ kind: "agent", agent_id: "mcp/claude.ai", on_behalf_of: "ann" })
          .post("/api/v1/invites", body)
      ).status,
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

  it("allows only human owners to list the selected brain's members", async () => {
    const path = `/api/v1/members?workspace_id=${workspaceId}`;
    const selection = { headers: { "x-sky-brain-workspace": workspaceId } };
    expect((await server.as(human("ed")).request(path, selection)).status).toBe(
      403,
    );
    expect(
      (await server.as(human("vic")).request(path, selection)).status,
    ).toBe(403);
    expect((await server.as(human("bob")).get(path)).status).toBe(404);
    const agent = server.as({
      kind: "agent",
      agent_id: "mcp/claude.ai",
      on_behalf_of: "ann",
    });
    expect((await agent.get(path)).status).toBe(403);
    const secondBrain = await seedWorkspace(db, {
      name: "Second brain",
      members: [{ userId: "ann", role: "owner" }],
    });
    expect(
      (
        await server
          .as(human("ann"))
          .request(`/api/v1/members?workspace_id=${secondBrain.id}`, selection)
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
