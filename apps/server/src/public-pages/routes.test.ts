import { readdir, readFile } from "node:fs/promises";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TOOL_GROUPS } from "./docs.ts";
import { mountPublicPages } from "./routes.ts";

let server: Server;
let url: string;

beforeAll(async () => {
  const app = express();
  mountPublicPages(app, "https://brain.example");
  server = createServer(app).listen(0, "127.0.0.1");
  await once(server, "listening");
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("public pages (D81)", () => {
  it.each(["/privacy", "/docs"])(
    "GET %s answers HTML without sign-in, under the strict CSP",
    async (path) => {
      const res = await fetch(`${url}${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(res.headers.get("content-security-policy")).toBe(
        "default-src 'self'; frame-ancestors 'none'",
      );
      const body = await res.text();
      // No inline script or style: the CSP would block them.
      expect(body).not.toMatch(/<script>|<style|style="/);
      expect(body).toContain('href="/public-pages/site.css"');
    },
  );

  it("names the public origin it was given", async () => {
    const docs = await (await fetch(`${url}/docs`)).text();
    expect(docs).toContain("https://brain.example/mcp");
    const privacy = await (await fetch(`${url}/privacy`)).text();
    expect(privacy).toContain("https://brain.example/mcp");
  });

  it("the privacy policy covers what the directory asks for", async () => {
    const body = await (await fetch(`${url}/privacy`)).text();
    for (const heading of [
      "What we collect",
      "How we use it",
      "Who else handles it",
      "How long we keep it",
      "Contact",
    ]) {
      expect(body).toContain(`<h2>${heading}</h2>`);
    }
  });

  it("serves the stylesheet and the theme script", async () => {
    const css = await fetch(`${url}/public-pages/site.css`);
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toContain("text/css");
    const js = await fetch(`${url}/public-pages/site.js`);
    expect(js.status).toBe(200);
    expect(js.headers.get("content-type")).toContain("javascript");
  });

  it("the docs list every MCP tool the server registers, once", async () => {
    const dir = join(import.meta.dirname, "..", "mcp");
    const registered = new Set<string>();
    for (const file of await readdir(dir)) {
      if (!file.endsWith(".ts") || file.includes(".test.")) continue;
      const source = await readFile(join(dir, file), "utf8");
      for (const m of source.matchAll(/registerTool\(\s*"([a-z_]+)"/g)) {
        registered.add(m[1] as string);
      }
    }
    const listed = TOOL_GROUPS.flatMap((g) => [...g.reads, ...g.writes]);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...registered].sort());
  });
});
