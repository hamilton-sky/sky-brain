// The MCP search and context tools use hybrid search (D47) when the server has an embedder:
// the tools call the REST routers in process, and those routers must get the same embedder
// as the app's own, or agents would search on words alone while the web app used meaning.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import { conceptEmbedder, testSemantic } from "../testing/fake-embedder.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import { callTool, CIMD_DOCUMENTS, tokensFor } from "./test/flow.ts";

let db: Db;
let server: AuthTestServer;
const tokens: Record<string, string> = {};
const semantic = testSemantic(
  conceptEmbedder([
    ["israel", "country", "jerusalem", "live"],
    ["mac", "laptop", "computer"],
  ]),
);

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({
    db,
    cimdDocuments: CIMD_DOCUMENTS,
    semantic,
  });
  Object.assign(tokens, await tokensFor(server, ["ann", "bob"]));
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await closeTestDb(db);
});

const tool = (who: string, name: string, args: Record<string, unknown>) =>
  callTool(server, tokens[who]!, name, args);

describe("mcp hybrid search", () => {
  it("search and context find an entry by meaning, and say so", async () => {
    const saved = await tool("ann", "capture", {
      kind: "fact",
      title: "I live in Israel",
      body: "Time zone Asia/Jerusalem.",
      summary: "The person lives in Israel.",
    });
    expect(saved.isError).toBe(false);
    await semantic.settle();

    const found = await tool("ann", "search", { q: "home country" });
    expect(found.body.match).toEqual({ mode: "hybrid" });
    expect(found.body.entries[0].id).toBe(saved.body.entry.id);

    const ctx = await tool("ann", "context", { q: "which country" });
    expect(ctx.isError).toBe(false);
    expect(JSON.stringify(ctx.body)).toContain("I live in Israel");
  });

  it("another person's agent finds nothing by meaning", async () => {
    const found = await tool("bob", "search", { q: "home country" });
    expect(found.body.match).toEqual({ mode: "hybrid" });
    expect(found.body.entries).toEqual([]);
  });
});
