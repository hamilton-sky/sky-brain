import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { hats, members, oauthConsent, workspaces } from "@sky-brain/db/schema";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import {
  startAuthTestServer,
  type AuthTestServer,
  type Browser,
} from "../testing/auth-harness.ts";
import {
  callTool,
  callWhoami,
  CIMD_DOCUMENTS,
  cimdDocument,
  CLAUDE_AI_CLIENT,
  expectChallenge,
  mcpInitialize,
  signInAndGetToken,
  SCOPE,
} from "./test/flow.ts";

const siblingId = "https://claude.ai.test/oauth/sibling-registration.json";
const callback = "https://claude.ai/api/mcp/auth_callback";
let db: Db;
let server: AuthTestServer;

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({
    db,
    cimdDocuments: {
      ...CIMD_DOCUMENTS,
      [siblingId]: cimdDocument(siblingId, "Claude", [callback]),
    },
  });
});

afterAll(async () => {
  await server?.close();
  if (db) await closeTestDb(db);
});

function post(browser: Browser, path: string, body: Record<string, unknown>) {
  return browser.request(`/api/v1/agents${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function refresh(refreshToken: string) {
  return server.browser().request("/api/auth/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: CLAUDE_AI_CLIENT,
    }),
  });
}

function userInfo(accessToken: string) {
  return server.browser().request("/api/auth/oauth2/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
}

function introspect(token: string, client_id: string, client_secret: string) {
  return server.browser().request("/api/auth/oauth2/introspect", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token, client_id, client_secret }),
  });
}

it("disconnects one exact registration across brains and keeps prior grants revoked after reconnect", async () => {
  const account = {
    subjectId: "disconnect-person",
    email: "disconnect-person@example.test",
  };
  const initial = await signInAndGetToken(server, { account });
  const person = await callWhoami(server, initial.accessToken);
  const home = person.workspaces[0]!.id;
  const capture = await callTool(server, initial.accessToken, "capture", {
    kind: "fact",
    title: "A note that survives disconnect",
    body: "Keep this note in the brain.",
    summary: "Keep the note.",
  });
  expect(capture.isError).toBe(false);
  const entryId = capture.body.entry.id as string;
  const sibling = await signInAndGetToken(server, {
    account,
    clientId: siblingId,
  });
  const otherUser = await signInAndGetToken(server, {
    account: { subjectId: "other-person", email: "other-person@example.test" },
  });
  const profile = await post(initial.browser, "/profiles", {
    slug: "reviewer",
    display_name: "Reviewer",
    kind: "worker",
  });
  expect(profile.status).toBe(201);
  const profileId = profile.body.profile.id as string;
  expect(
    (
      await post(initial.browser, "/bind", {
        client_id: CLAUDE_AI_CLIENT,
        profile_ids: [profileId],
      })
    ).status,
  ).toBe(200);

  const [homeHat] = await db
    .insert(hats)
    .values({
      workspaceId: home,
      slug: "reviewing",
      name: "Reviewing",
    })
    .returning({ id: hats.id });
  expect(
    (
      await post(initial.browser, "/hats/bind", {
        client_id: CLAUDE_AI_CLIENT,
        hat_id: homeHat!.id,
      })
    ).status,
  ).toBe(200);

  const [shared] = await db
    .insert(workspaces)
    .values({ name: "Team" })
    .returning({ id: workspaces.id });
  await db.insert(members).values({
    userId: person.user_id,
    workspaceId: shared!.id,
    role: "editor",
  });
  const select = (id: string) => () => Promise.resolve(id);
  const second = await signInAndGetToken(server, {
    account,
    chooseWorkspace: select(shared!.id),
  });
  expect(
    (await initial.browser.request("/api/v1/agents")).body.apps,
  ).toHaveLength(2);
  expect(
    (
      await post(server.browser(), "/disconnect", {
        client_id: CLAUDE_AI_CLIENT,
      })
    ).status,
  ).toBe(401);

  expect((await userInfo(initial.accessToken)).status).toBe(200);
  const disconnected = await post(initial.browser, "/disconnect", {
    client_id: CLAUDE_AI_CLIENT,
  });
  expect(disconnected.status).toBe(204);
  expect(
    await db
      .select()
      .from(oauthConsent)
      .where(
        and(
          eq(oauthConsent.userId, person.user_id),
          eq(oauthConsent.clientId, CLAUDE_AI_CLIENT),
        ),
      ),
  ).toEqual([]);
  expect(
    (
      await post(initial.browser, "/disconnect", {
        client_id: CLAUDE_AI_CLIENT,
      })
    ).status,
  ).toBe(404);

  const roster = await initial.browser.request("/api/v1/agents");
  expect(
    roster.body.apps.map((app: { client_id: string }) => app.client_id),
  ).toEqual([siblingId]);
  expect(roster.body.profiles).toContainEqual(
    expect.objectContaining({ id: profileId }),
  );
  expect(
    (await initial.browser.request("/api/v1/agents/hats")).body.hats,
  ).toContainEqual(expect.objectContaining({ id: homeHat!.id }));
  const retained = await callTool(server, sibling.accessToken, "get", {
    entry_id: entryId,
  });
  expect(retained.isError).toBe(false);
  expect(retained.body.entry.id).toBe(entryId);
  expect((await mcpInitialize(server, otherUser.accessToken)).status).toBe(200);
  expect((await refresh(otherUser.refreshToken)).status).toBe(200);

  const refused = async () => {
    for (const old of [initial, second]) {
      expectChallenge(server, await mcpInitialize(server, old.accessToken));
      expect((await userInfo(old.accessToken)).status).toBe(401);
      const response = await refresh(old.refreshToken);
      expect(response.status).toBe(400);
      expect(response.body.error).toBe("invalid_grant");
    }
  };
  await refused();
  const reconnected = await signInAndGetToken(server, {
    account,
    chooseWorkspace: select(home),
  });
  const connection = await callWhoami(server, reconnected.accessToken);
  expect(connection.agent?.profile).toBeNull();
  expect(connection.identity).toBeNull();
  expect((await userInfo(reconnected.accessToken)).status).toBe(200);
  expect((await refresh(reconnected.refreshToken)).status).toBe(200);
  await refused();
});

it("reports revoked JWTs inactive to a confidential client after reconnect", async () => {
  const registered = await server
    .browser()
    .request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_name: "Confidential test model",
        redirect_uris: [callback],
        token_endpoint_auth_method: "client_secret_post",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        scope: SCOPE,
      }),
    });
  expect(registered.status).toBe(201);
  const clientId = registered.body.client_id as string;
  const clientSecret = registered.body.client_secret as string;
  const account = {
    subjectId: "confidential-disconnect",
    email: "confidential@example.test",
  };
  const options = { account, clientId, clientSecret, redirectUri: callback };
  const first = await signInAndGetToken(server, options);
  const check = (token: string) => introspect(token, clientId, clientSecret);
  expect((await check(first.accessToken)).body.active).toBe(true);
  expect(
    (await post(first.browser, "/disconnect", { client_id: clientId })).status,
  ).toBe(204);
  const reconnected = await signInAndGetToken(server, options);
  expect((await check(first.accessToken)).body).toEqual({ active: false });
  expect((await check(reconnected.accessToken)).body.active).toBe(true);
  expect((await check(reconnected.refreshToken)).body.active).toBe(true);
});
