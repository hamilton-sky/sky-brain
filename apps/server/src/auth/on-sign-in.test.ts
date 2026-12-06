import { and, eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { invites, members, user, workspaces } from "@sky-brain/db/schema";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { acceptReceivedInvite } from "@sky-brain/board/workspaces/invites-use-cases";
import { memberRole } from "@sky-brain/kernel/scope/member-role";
import {
  startAuthTestServer,
  type AuthTestServer,
  type PerministerAccount,
} from "../testing/auth-harness.ts";
import {
  closeTestDb,
  createTestDb,
  seedWorkspace,
  type Db,
} from "../testing/harness.ts";
import { onSessionCreated, onSignIn } from "./on-sign-in.ts";

let db: Db;
let server: AuthTestServer;

beforeAll(async () => {
  db = await createTestDb();
  try {
    server = await startAuthTestServer({ db });
  } catch (error) {
    await closeTestDb(db);
    throw error;
  }
  return async () => {
    await server.close();
    await closeTestDb(db);
  };
});

/** One whole sign-in in a fresh browser. */
async function signIn(account: PerministerAccount) {
  server.setPerministerAccount(account);
  const b = server.browser();
  const start = await b.request("/api/auth/sign-in/social", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      provider: "perminister",
      callbackURL: "/",
      errorCallbackURL: "/sign-in",
    }),
  });
  const back = await b.request(server.approve(start.body.url as string));
  const done = await b.request(back.next!);
  expect(done.next).toMatch(/^(http:\/\/127\.0\.0\.1:\d+)?\/$/);
  const session = await b.request("/api/auth/get-session");
  return { id: session.body.user.id as string, browser: b };
}

async function membershipsOf(userId: string) {
  return db
    .select({
      workspaceId: members.workspaceId,
      role: members.role,
      name: workspaces.name,
    })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(eq(members.userId, userId));
}

async function seedInvite(email: string, role: "editor" | "viewer") {
  const ws = await seedWorkspace(db, {
    name: `Shared with ${email}`,
    members: [{ userId: "someone-else", role: "owner" }],
  });
  await db
    .insert(invites)
    .values({ workspaceId: ws.id, email, role, invitedBy: "someone-else" });
  return ws.id;
}

async function inviteOf(workspaceId: string) {
  const [row] = await db
    .select({ acceptedAt: invites.acceptedAt })
    .from(invites)
    .where(eq(invites.workspaceId, workspaceId));
  return row!;
}

describe("sign-in", () => {
  it("sign-in: a verified person with no Perminister organization gets their own workspace as owner once", async () => {
    // Public registration (D29): no organization for the sky-brain product is needed.
    const account = {
      subjectId: "subject-own",
      email: "own@example.com",
      productIds: [],
    };
    const { id: first } = await signIn(account);
    const { id: second } = await signIn(account);
    expect(second).toBe(first);

    const users = await db
      .select({ id: sql<string>`id` })
      .from(sql`"user"`)
      .where(sql`email = ${"own@example.com"}`);
    expect(users).toHaveLength(1);
    const accounts = await db
      .select({
        providerId: sql<string>`provider_id`,
        accountId: sql<string>`account_id`,
      })
      .from(sql`"account"`)
      .where(sql`user_id = ${first}`);
    expect(accounts).toEqual([
      { providerId: "perminister", accountId: "subject-own" },
    ]);
    const rows = await membershipsOf(first);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.role).toBe("owner");
    expect(rows[0]!.name).toBe("own@example.com");
  });

  it("sign-in: two people get two walled-off workspaces", async () => {
    const { id: ann } = await signIn({
      subjectId: "subject-wa",
      email: "wa@example.com",
    });
    const { id: bob } = await signIn({
      subjectId: "subject-wb",
      email: "wb@example.com",
    });
    const [annWs] = await membershipsOf(ann);
    const [bobWs] = await membershipsOf(bob);
    expect(annWs!.workspaceId).not.toBe(bobWs!.workspaceId);
    const annActor = { kind: "human" as const, user_id: ann };
    const bobActor = { kind: "human" as const, user_id: bob };

    // Allowed: each in their own.
    expect(await memberRole(db, annWs!.workspaceId, annActor)).toBe("owner");
    expect(
      (await resolveScope(db, bobActor, { workspace_id: bobWs!.workspaceId }))
        .role,
    ).toBe("owner");
    // Refused: each in the other's (hard rule 4).
    expect(await memberRole(db, bobWs!.workspaceId, annActor)).toBeUndefined();
    expect(await memberRole(db, annWs!.workspaceId, bobActor)).toBeUndefined();
    await expect(
      resolveScope(db, annActor, { workspace_id: bobWs!.workspaceId }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      resolveScope(db, bobActor, { workspace_id: annWs!.workspaceId }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("sign-in leaves a pending invitation and creates a personal workspace", async () => {
    // Invited as `Invitee@Example.com`; Perminister gives the lower-case email.
    const shared = await seedInvite("Invitee@Example.com", "editor");
    const { id, browser } = await signIn({
      subjectId: "subject-invitee",
      email: "invitee@example.com",
    });
    const rows = await membershipsOf(id);
    expect(rows).toHaveLength(1);
    const [own] = rows;
    expect(own!.role).toBe("owner");
    expect(own!.name).toBe("invitee@example.com");
    expect((await inviteOf(shared)).acceptedAt).toBeNull();
    const pending = await browser.request("/api/v1/me/invites");
    expect(pending.status).toBe(200);
    expect(pending.body.invites).toMatchObject([
      { workspace_id: shared, role: "editor" },
    ]);
  });

  it("an existing account can accept an invitation without signing in again", async () => {
    const account = { subjectId: "subject-later", email: "later@example.com" };
    const { id, browser } = await signIn(account);
    expect(await membershipsOf(id)).toHaveLength(1);

    const shared = await seedInvite("later@example.com", "viewer");
    expect((await inviteOf(shared)).acceptedAt).toBeNull();
    const pending = await browser.request("/api/v1/me/invites");
    const inviteId = pending.body.invites[0].id;
    const accepted = await browser.request(
      `/api/v1/me/invites/${inviteId}/accept`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      },
    );
    expect(accepted.status).toBe(200);
    expect(accepted.body).toEqual({ workspace_id: shared });

    const rows = await membershipsOf(id);
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.role === "owner")).toHaveLength(1);
    expect(rows.find((r) => r.workspaceId === shared)!.role).toBe("viewer");
    expect((await inviteOf(shared)).acceptedAt).toBeInstanceOf(Date);
  });
});

describe("onSignIn", () => {
  it("accepting preserves an existing membership and retries are idempotent", async () => {
    const ws = await seedWorkspace(db, {
      name: "Already in",
      members: [{ userId: "direct-user", role: "viewer" }],
    });
    await db
      .insert(user)
      .values({
        id: "direct-user",
        name: "Direct",
        email: "direct@example.com",
        emailVerified: true,
      });
    const [invitation] = await db
      .insert(invites)
      .values({
        workspaceId: ws.id,
        email: "direct@example.com",
        role: "editor",
        invitedBy: "someone-else",
      })
      .returning();
    const accept = () =>
      acceptReceivedInvite(
        db,
        { actor: { kind: "human", user_id: "direct-user" } },
        invitation!.id,
        new Date(),
      );
    expect(await accept()).toEqual({ workspace_id: ws.id });
    const acceptedAt = (await inviteOf(ws.id)).acceptedAt;
    expect(await accept()).toEqual({ workspace_id: ws.id });
    expect((await inviteOf(ws.id)).acceptedAt).toEqual(acceptedAt);

    // The existing row wins: an invite never changes a role already held.
    expect(
      await memberRole(db, ws.id, { kind: "human", user_id: "direct-user" }),
    ).toBe("viewer");
    // Acceptance preserves the existing row.
    const rows = await db
      .select({ workspaceId: members.workspaceId })
      .from(members)
      .where(eq(members.userId, "direct-user"));
    expect(rows).toHaveLength(1);
    expect((await inviteOf(ws.id)).acceptedAt).toBeInstanceOf(Date);
  });

  it("onSignIn: a person removed from every workspace gets a new own workspace", async () => {
    await onSignIn(db, {
      userId: "removed-user",
      email: "removed@example.com",
    });
    await db.delete(members).where(eq(members.userId, "removed-user"));
    await onSignIn(db, {
      userId: "removed-user",
      email: "removed@example.com",
    });
    const rows = await db
      .select({ role: members.role })
      .from(members)
      .where(
        and(eq(members.userId, "removed-user"), eq(members.role, "owner")),
      );
    expect(rows).toHaveLength(1);
  });

  it("onSignIn: a failed sign-in grant is logged with the user id, not the email", async () => {
    await db.execute(
      sql`insert into "user" (id, name, email, email_verified) values ('failing-user', 'F', 'failing@example.com', true)`,
    );
    // The same database, except that every transaction fails.
    const broken = Object.assign(Object.create(db) as Db, {
      // A Drizzle query error carries the query's parameters, the email among them.
      transaction: () =>
        Promise.reject(
          Object.assign(
            new Error("Failed query, params: failing@example.com"),
            {
              cause: { code: "57P01" },
            },
          ),
        ),
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(
        onSessionCreated(broken)({ userId: "failing-user" }),
      ).rejects.toThrow("Failed query");
      const logged = log.mock.calls.flat().map(String).join(" ");
      expect(logged).toContain("failing-user");
      expect(logged).toContain("57P01");
      expect(logged).not.toContain("failing@example.com");
    } finally {
      log.mockRestore();
    }
  });
});
