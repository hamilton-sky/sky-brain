import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { members, projects, workspaces } from "@sky-brain/db/schema";
import {
  callTool,
  callWhoami,
  CLAUDE_AI_CLIENT,
  decodeJwt,
  expectChallenge,
  mcpInitialize,
  mcpPost,
  rpcResult,
  signInAndGetToken,
  SCOPE,
  useMcpFlowFixture,
} from "./test/flow.ts";

const fixture = useMcpFlowFixture();

describe("OAuth workspace selection", () => {
  it("scopes concurrent grants by consent and preserves their workspace on refresh", async () => {
    const { server, db } = fixture;
    const account = {
      subjectId: "choose-brain",
      email: "choose-brain@example.test",
      firstName: "Chooser",
    };
    const original = await signInAndGetToken(server, { account });
    const { user_id: userId, workspaces: originalChoices } = await callWhoami(
      server,
      original.accessToken,
    );
    const home = originalChoices[0]!.id;
    const legacyClaims = decodeJwt(original.accessToken);
    delete legacyClaims.workspace_id;
    const legacyAccessToken = await server.signJwt(legacyClaims);
    const legacy = await callWhoami(server, legacyAccessToken);
    expect(legacy.workspaces.map(({ id }) => id)).toEqual([home]);
    const [shared, unrelated] = await db
      .insert(workspaces)
      .values([{ name: "Shared" }, { name: "Unrelated" }])
      .returning({ id: workspaces.id });
    await db.insert(members).values({
      workspaceId: shared!.id,
      userId,
      role: "editor",
    });

    expectChallenge(server, await mcpInitialize(server, legacyAccessToken));
    await db.insert(projects).values({
      name: "Private home project",
      slug: "private-home-project",
      workspaceId: home,
    });

    const chosen = await signInAndGetToken(server, {
      account,
      chooseWorkspace: async (browser, consentPath) => {
        const choices = await browser.request("/api/auth/consent-workspaces");
        expect(choices.status).toBe(200);
        expect(choices.body).toEqual([
          { id: home, name: originalChoices[0]!.name },
          { id: shared!.id, name: "Shared" },
        ]);
        const oauth_query = new URL(consentPath, server.url).search.slice(1);
        for (const selection of [undefined, unrelated!.id]) {
          const headers = new Headers({ "content-type": "application/json" });
          if (selection)
            headers.set("x-sky-brain-consent-workspace", selection);
          const response = await browser.request("/api/auth/oauth2/consent", {
            method: "POST",
            headers,
            body: JSON.stringify({ accept: true, oauth_query }),
          });
          expect(response.status).toBe(400);
          expect(response.body.error).toBe("invalid_request");
          expect(response.body.code).toBe("workspace_unavailable");
        }
        return shared!.id;
      },
    });
    expect(chosen.landed).toMatch(/^\/consent\?/);
    expect(decodeJwt(chosen.accessToken).workspace_id).toBe(shared!.id);

    const browserOverride = await chosen.browser.request("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${chosen.accessToken}`,
        "x-sky-brain-workspace": home,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "whoami", arguments: {} },
      }),
    });
    expect(browserOverride.status).toBe(200);
    expect(rpcResult(browserOverride).result.structuredContent).toEqual(
      expect.objectContaining({
        workspaces: [expect.objectContaining({ id: shared!.id })],
      }),
    );
    const originalAgain = await callWhoami(server, original.accessToken);
    expect(originalAgain.workspaces.map(({ id }) => id)).toEqual([home]);

    const blockedRead = await callTool(
      server,
      chosen.accessToken,
      "list_projects",
      {
        workspace_id: home,
      },
    );
    expect(blockedRead.body).toEqual({ projects: [] });
    const homeRead = await callTool(
      server,
      original.accessToken,
      "list_projects",
      {},
    );
    expect(homeRead.body.projects).toEqual([
      expect.objectContaining({ name: "Private home project" }),
    ]);

    const blockedWrite = await callTool(
      server,
      chosen.accessToken,
      "create_project",
      {
        workspace_id: home,
        name: "Wrong brain",
      },
    );
    expect(blockedWrite.isError).toBe(true);

    const allowedWrite = await callTool(
      server,
      chosen.accessToken,
      "create_project",
      {
        workspace_id: shared!.id,
        name: "Right brain",
      },
    );
    expect(allowedWrite.isError).toBe(false);

    const refresh = (refreshToken: string) =>
      server.browser().request("/api/auth/oauth2/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: CLAUDE_AI_CLIENT,
        }).toString(),
      });
    const refreshed = await refresh(chosen.refreshToken);
    expect(refreshed.status).toBe(200);
    const accessToken = refreshed.body.access_token as string;
    expect(decodeJwt(accessToken).workspace_id).toBe(shared!.id);

    await db
      .delete(members)
      .where(
        and(eq(members.userId, userId), eq(members.workspaceId, shared!.id)),
      );
    expectChallenge(server, await mcpInitialize(server, accessToken));
    const refusedRefresh = await refresh(
      refreshed.body.refresh_token as string,
    );
    expect(refusedRefresh.status).toBe(400);
    expect(refusedRefresh.body.error).toBe("invalid_grant");
    expect(
      (await mcpPost(server, original.accessToken, "tools/list", {})).status,
    ).toBe(200);
  });

  it("returns a JSON callback for a ChatGPT-shaped client approving a shared brain", async () => {
    const { server, db } = fixture;
    const account = {
      subjectId: "chatgpt-consent",
      email: "chatgpt-consent@example.test",
    };
    const personal = await signInAndGetToken(server, { account });
    const who = await callWhoami(server, personal.accessToken);
    const [shared] = await db
      .insert(workspaces)
      .values({ name: "ChatGPT sharing fixture" })
      .returning({ id: workspaces.id });
    await db.insert(members).values([
      { workspaceId: shared!.id, userId: "other-owner", role: "owner" },
      { workspaceId: shared!.id, userId: who.user_id, role: "viewer" },
    ]);
    const redirectUri =
      "https://chatgpt.example.test/connector/oauth/callback?channel=mcp";
    const registration = await server
      .browser()
      .request("/api/auth/oauth2/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client_name: "ChatGPT (test)",
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          scope: SCOPE,
        }),
      });
    expect(registration.status).toBe(201);
    const grant = await signInAndGetToken(server, {
      account,
      clientId: registration.body.client_id as string,
      redirectUri,
      chooseWorkspace: () => Promise.resolve(shared!.id),
      onConsent: (response) => {
        expect(response.status).toBe(200);
        expect(response.body.redirect).toBe(true);
        const url = new URL(response.body.url as string);
        expect(url.origin + url.pathname).toBe(redirectUri.split("?")[0]);
        expect(url.searchParams.get("channel")).toBe("mcp");
        expect(url.searchParams.has("code")).toBe(true);
      },
    });
    expect(decodeJwt(grant.accessToken).workspace_id).toBe(shared!.id);
  });
});
