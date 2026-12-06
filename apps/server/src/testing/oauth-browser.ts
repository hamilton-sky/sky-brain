// The fake Perminister browser step shared by OAuth and MCP integration tests.
import { expect } from "vitest";
import type { AuthTestServer, Browser } from "./auth-harness.ts";

export async function followOAuthSignIn(
  server: AuthTestServer,
  browser: Browser,
  signIn: string,
): Promise<string> {
  const url = new URL(signIn, server.url);
  expect(url.origin).toBe(server.url);
  expect(url.pathname).toBe("/sign-in");
  expect(url.search).not.toBe("");
  const start = await browser.request("/api/auth/sign-in/social", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      provider: "perminister",
      callbackURL: "/",
      errorCallbackURL: "/sign-in",
      oauth_query: url.search.slice(1),
    }),
  });
  expect(start.status).toBe(200);
  const startUrl: unknown = start.body?.url;
  expect(startUrl).toMatch(`${server.perministerUrl}/oauth/authorize?`);
  const back = await browser.request(server.approve(startUrl as string));
  expect(back.next).toMatch(/^\/api\/auth\/callback\/perminister\?/);
  const done = await browser.request(back.next!);
  // The callback can return Location: / alongside the OAuth continuation in the JSON body.
  const continuation: unknown =
    done.body?.redirect === true ? done.body.url : done.next;
  expect(typeof continuation).toBe("string");
  return continuation as string;
}
