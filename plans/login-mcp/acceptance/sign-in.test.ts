// Story: A person signs in with Perminister (own workspace, invites, session cookie).
import { describe, expect, it } from "vitest";
import { seedWorkspace } from "../../../apps/server/src/testing/harness.ts";
import { invites, members } from "../../../packages/db/src/schema.ts";
import {
  account,
  accountsForSubject,
  callWhoami,
  connect,
  email,
  expectApiError,
  pathOf,
  setup,
  signIn,
  usersWithEmail,
  type Db,
} from "./helpers.ts";

const ANN = account(email("ann"));
const BEN = account(email("ben"));
const CARL = account(email("carl"));
const DORA = account(email("dora"));
const EVE = account(email("eve"));
const FRED = account(email("fred"));
const GINA = account(email("gina"));
const HUGO = account(email("hugo"));
const SAME = account(email("same"));
const UPPER = account(email("upper").toUpperCase());
const INVITE_CASE = account(email("invcase"));
const INVITE_UPPER = account(email("invupper").toUpperCase());

const ctx = setup();

async function membershipsOf(db: Db, userId: string) {
  const rows = await db.select().from(members);
  return rows.filter((r) => r.userId === userId);
}

async function userIdOf(db: Db, address: string): Promise<string> {
  const users = await usersWithEmail(db, address);
  expect(users).toHaveLength(1);
  return users[0]!.id;
}

async function invitedWorkspace(db: Db, invitee: string, role: "editor" | "viewer") {
  const ws = await seedWorkspace(db, {
    name: "Shared " + invitee,
    members: [{ userId: "someOtherOwner" + Math.random().toString(36).slice(2, 10), role: "owner" }],
  });
  const [inv] = await db
    .insert(invites)
    .values({ workspaceId: ws.id, email: invitee, role, invitedBy: "someOtherOwner" })
    .returning();
  return { workspaceId: ws.id, inviteId: inv!.id };
}

async function inviteRow(db: Db, id: string) {
  const rows = await db.select().from(invites);
  return rows.find((r) => r.id === id)!;
}

describe("GET /sign-in", () => {
  // - [ ] `GET /sign-in` answers 200 `text/html` with a "Sign in with Perminister" button.
  // Interfaces: "`GET /sign-in` (any query) answers HTML holding a button `id="perminister"`"
  it("GET /sign-in answers 200 text/html with a Sign in with Perminister button", async () => {
    const server = await ctx.server();
    const res = await server.browser().request("/sign-in");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toMatch(/^text\/html/);
    expect(res.text).toMatch(/<button[^>]*id="perminister"/);
    expect(res.text).toContain("Sign in with Perminister");
  });
});

describe("a person with sky-brain access gets their own workspace", () => {
  // - [ ] Signing in with a Perminister account whose token exchange lists an organization for
  //       product `sky-brain` creates that person (a `user` row, and an `account` row with
  //       `provider_id` `perminister` and `account_id` equal to the Perminister `subjectId`; ...),
  //       one workspace of their own and an `owner` membership in it. Signing in again creates no
  //       second user, workspace or membership.
  it("signing in with sky-brain access creates the user, a perminister account row, one workspace and an owner membership", async () => {
    const server = await ctx.server();
    const { callback } = await signIn(server, ANN);
    expect(pathOf(server, callback.next)).not.toMatch(/error=/);
    const id = await userIdOf(ctx.db, ANN.email!);
    const accounts = await accountsForSubject(ctx.db, ANN.subjectId);
    expect(accounts).toEqual([
      { user_id: id, provider_id: "perminister", account_id: ANN.subjectId },
    ]);
    const rows = await membershipsOf(ctx.db, id);
    expect(rows.map((r) => r.role)).toEqual(["owner"]);
  });

  // Edge: "A person signs in a second time | No new workspace, no new membership"
  it("signing in again creates no second user, workspace or membership", async () => {
    const server = await ctx.server();
    await signIn(server, BEN);
    const id = await userIdOf(ctx.db, BEN.email!);
    const first = await membershipsOf(ctx.db, id);
    await signIn(server, BEN);
    await signIn(server, BEN);
    expect(await usersWithEmail(ctx.db, BEN.email!)).toHaveLength(1);
    const after = await membershipsOf(ctx.db, id);
    expect(after).toHaveLength(1);
    expect(after[0]!.workspaceId).toBe(first[0]!.workspaceId);
    expect(after[0]!.role).toBe("owner");
  });

  // Edge: "Same Perminister `subjectId` signs in again | Same user (the `account` row is keyed by
  // `subjectId`), no new workspace"
  it("the same Perminister subjectId signing in again is the same user with no new workspace", async () => {
    const server = await ctx.server();
    await signIn(server, SAME);
    const [before] = await accountsForSubject(ctx.db, SAME.subjectId);
    expect(before).toBeTruthy();
    const ownBefore = await membershipsOf(ctx.db, before!.user_id);
    await signIn(server, { ...SAME });
    const after = await accountsForSubject(ctx.db, SAME.subjectId);
    expect(after).toHaveLength(1);
    expect(after[0]!.user_id).toBe(before!.user_id);
    expect(await membershipsOf(ctx.db, before!.user_id)).toEqual(ownBefore);
  });

  // Edge: "Email in another case (`Ann@X.com` vs `ann@x.com`) in Perminister or an invite | Matches"
  it("a Perminister email in upper case signs in as one person with one own workspace", async () => {
    const server = await ctx.server();
    await signIn(server, UPPER);
    await signIn(server, UPPER);
    const id = await userIdOf(ctx.db, UPPER.email!);
    expect((await membershipsOf(ctx.db, id)).map((r) => r.role)).toEqual(["owner"]);
  });

  // Edge: "A person later removed from every workspace, their own included | Next sign-in gives
  // them a new own workspace (no `members` row means first-board rules)"
  it("a person removed from every workspace gets a new own workspace at the next sign-in", async () => {
    const server = await ctx.server();
    await signIn(server, HUGO);
    const id = await userIdOf(ctx.db, HUGO.email!);
    const [old] = await membershipsOf(ctx.db, id);
    await ctx.db.execute(`delete from members where user_id = '${id.replace(/'/g, "''")}'`);
    expect(await membershipsOf(ctx.db, id)).toHaveLength(0);
    await signIn(server, HUGO);
    const after = await membershipsOf(ctx.db, id);
    expect(after.map((r) => r.role)).toEqual(["owner"]);
    expect(after[0]!.workspaceId).not.toBe(old!.workspaceId);
  });
});

describe("two people stay walled off", () => {
  // - [ ] Two such people who sign in get two workspaces, and neither can see the other's:
  //       each one's `whoami` (...) lists exactly one workspace, their own as `owner`, and the two
  //       `id`s differ (hard rule 4).
  it("two people with access each see exactly their own workspace in whoami, with different ids", async () => {
    const server = await ctx.server();
    const a = await callWhoami(server, (await connect(server, CARL)).access_token);
    const b = await callWhoami(server, (await connect(server, DORA)).access_token);
    expect(a.whoami.email).toBe(CARL.email);
    expect(b.whoami.email).toBe(DORA.email);
    expect(a.whoami.workspaces).toHaveLength(1);
    expect(b.whoami.workspaces).toHaveLength(1);
    expect(a.whoami.workspaces[0]!.role).toBe("owner");
    expect(b.whoami.workspaces[0]!.role).toBe("owner");
    expect(a.whoami.workspaces[0]!.id).not.toBe(b.whoami.workspaces[0]!.id);
  });
});

describe("verified recipients explicitly accept workspace invitations", () => {
  const accept = (browser: Awaited<ReturnType<typeof signIn>>["browser"], invitationId: string) =>
    browser.request(`/api/v1/me/invites/${invitationId}/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });

  it.each([
    { who: EVE, address: EVE.email!, role: "editor" },
    { who: FRED, address: FRED.email!, role: "viewer", existing: true },
    { who: INVITE_CASE, address: INVITE_CASE.email!.toUpperCase(), role: "editor" },
    { who: INVITE_UPPER, address: INVITE_UPPER.email!.toLowerCase(), role: "viewer" },
  ] as const)("lists a pending $role invitation for $address until acceptance", async ({ who, address, role, ...options }) => {
    const server = await ctx.server();
    const originalSession = "existing" in options ? await signIn(server, who) : undefined;
    const inv = await invitedWorkspace(ctx.db, address, role);
    const { browser } = originalSession ?? await signIn(server, who);
    const id = await userIdOf(ctx.db, who.email!);
    const before = await membershipsOf(ctx.db, id);
    expect(before).toHaveLength(1);
    expect(before[0]!.role).toBe("owner");
    expect((await inviteRow(ctx.db, inv.inviteId)).acceptedAt).toBeNull();

    const pending = await browser.request("/api/v1/me/invites");
    expect(pending.status).toBe(200);
    expect(pending.body.invites).toMatchObject([{ id: inv.inviteId, workspace_id: inv.workspaceId, role }]);
    const accepted = await accept(browser, inv.inviteId);
    expect(accepted.status).toBe(200);
    expect(accepted.body).toEqual({ workspace_id: inv.workspaceId });
    expect((await browser.request("/api/v1/me/invites")).body.invites).toEqual([]);
    const rows = await membershipsOf(ctx.db, id);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.workspaceId === inv.workspaceId)?.role).toBe(role);
    expect((await inviteRow(ctx.db, inv.inviteId)).acceptedAt).toBeInstanceOf(Date);
  });

  it("whoami lists the brain the verified recipient selects during consent", async () => {
    const server = await ctx.server();
    const inv = await invitedWorkspace(ctx.db, GINA.email!, "editor");
    const { browser } = await signIn(server, GINA);
    const token = (await connect(server, GINA)).access_token;
    const before = await callWhoami(server, token);
    expect(before.whoami.workspaces).toHaveLength(1);
    expect((await accept(browser, inv.inviteId)).status).toBe(200);
    expect((await callWhoami(server, token)).whoami.workspaces).toEqual(before.whoami.workspaces);
    const shared = await connect(server, GINA, { workspaceId: inv.workspaceId });
    const { whoami } = await callWhoami(server, shared.access_token);
    expect(whoami.email).toBe(GINA.email);
    expect(whoami.workspaces).toMatchObject([{ id: inv.workspaceId, role: "editor" }]);
  });
});

describe("the session cookie on /api/v1", () => {
  // - [ ] With the session cookie the sign-in set, a request to `/api/v1/<unknown path>` answers
  //       404 (the caller is known); without it, 401 `unauthenticated`.
  it("with the session cookie /api/v1/<unknown path> answers 404", async () => {
    const server = await ctx.server();
    const { browser } = await signIn(server, ANN);
    const res = await browser.request("/api/v1/no-such-route");
    expect(res.status).toBe(404);
  });

  it("without the session cookie /api/v1/<unknown path> answers 401 unauthenticated", async () => {
    const server = await ctx.server();
    const res = await server.browser().request("/api/v1/no-such-route");
    expectApiError(res, 401, "unauthenticated");
  });

  // Edge: "`X-Dev-Actor` with the dev header off | Still 401 `dev_actor_disabled` (D15), even with
  // a valid session"
  it("X-Dev-Actor with the dev header off answers 401 dev_actor_disabled even with a valid session", async () => {
    const server = await ctx.server();
    const { browser, callback } = await signIn(server, ANN);
    expect(pathOf(server, callback.next)).not.toMatch(/error=/);
    const res = await browser.request("/api/v1/no-such-route", {
      headers: { "x-dev-actor": JSON.stringify({ kind: "human", user_id: "someoneElse" }) },
    });
    expectApiError(res, 401, "dev_actor_disabled");
  });
});
