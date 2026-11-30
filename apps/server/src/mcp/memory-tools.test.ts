// The MCP memory tools end to end (BUILD-PLAN step 1): a real OAuth access token, the tools
// listed, a capture that lands in the Inbox as proposed, search and get, and another person's
// brain refused. There is no tool to approve, reject or revise; request_approval (D31) only asks,
// and returns a link to sky-brain's own page.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import { conceptEmbedder, testSemantic } from "../testing/fake-embedder.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import { callTool, CIMD_DOCUMENTS, tokensFor, toolNames } from "./test/flow.ts";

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

const capture = {
  kind: "decision",
  title: "Sharing waits for step 8",
  body: "We said no to sharing memories before step 8 until the measure gate.",
  summary: "No sharing before step 8.",
  questions: ["When does sharing come?"],
};

describe("mcp memory tools", () => {
  it("lists capture, search, get and list_memories, and nothing that approves", async () => {
    const names = await toolNames(server, tokens.ann!);
    expect(names).toEqual(
      expect.arrayContaining(["capture", "search", "get", "list_memories"]),
    );
    for (const name of names) expect(name).not.toMatch(/approve|reject|revise/);
  });

  it("list_memories shows the person's About me, Inbox and Notebook", async () => {
    const { body } = await tool("ann", "list_memories", {});
    expect(body.memories.map((m: { layer: string }) => m.layer).sort()).toEqual(
      ["core", "long", "short"],
    );
  });

  it("capture lands in the Inbox as proposed; search and get find it", async () => {
    const saved = await tool("ann", "capture", capture);
    expect(saved.isError).toBe(false);
    expect(saved.body.entry).toMatchObject({
      layer: "short",
      trust: "proposed",
      author_kind: "agent",
    });
    const found = await tool("ann", "search", { q: "sharing step" });
    expect(found.body.entries[0].id).toBe(saved.body.entry.id);
    const got = await tool("ann", "get", { entry_id: saved.body.entry.id });
    expect(got.body.entry.body).toBe(capture.body);
    expect(got.body.versions).toHaveLength(1);
  });

  it("capture without a summary is refused", async () => {
    const { isError } = await tool("ann", "capture", {
      ...capture,
      summary: undefined,
    });
    expect(isError).toBe(true);
  });

  it("another person's agent finds nothing of it and cannot get it", async () => {
    const saved = await tool("ann", "capture", {
      ...capture,
      title: "Ann only",
    });
    const found = await tool("bob", "search", { q: "sharing step" });
    expect(found.body.entries).toHaveLength(0);
    const got = await tool("bob", "get", { entry_id: saved.body.entry.id });
    expect(got.isError).toBe(true);
    expect(got.body.status).toBe(404);
  });
});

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

describe("mcp approval tools", () => {
  it("asks, returns a link, and stays pending until the person decides", async () => {
    const captured = await tool("ann", "capture", {
      kind: "decision",
      title: "Bedtime is 20:30",
      body: "On school nights the kids go to bed at 20:30.",
      summary: "School-night bedtime is 20:30.",
    });
    expect(captured.isError).toBe(false);
    const entryId = captured.body.entry.id as string;

    const asked = await tool("ann", "request_approval", {
      items: [{ kind: "entry", id: entryId }],
      reason: "Keep the bedtime rule",
    });
    expect(asked.isError).toBe(false);
    const approval = asked.body.approval;
    expect(approval.status).toBe("pending");
    expect(approval.url).toBe(`${server.url}/a/${approval.id}`);
    // The reply tells the agent to send the link, so the person is not left without it.
    expect(asked.body.next_step).toContain(approval.url);

    const status = await tool("ann", "approval_status", { id: approval.id });
    expect(status.body.approval.status).toBe("pending");
    expect(status.body.next_step).toBeUndefined();

    const other = await tool("bob", "approval_status", { id: approval.id });
    expect(other.isError).toBe(true);
    expect(other.body.status).toBe(404);

    // D74: without the id, list_approvals finds the request and its link; not for another brain.
    const listed = await tool("ann", "list_approvals", {});
    expect(listed.isError).toBe(false);
    const mine = listed.body.approvals.find(
      (a: { id: string }) => a.id === approval.id,
    );
    expect(mine.status).toBe("pending");
    expect(mine.url).toBe(approval.url);
    const theirs = await tool("bob", "list_approvals", { hours: 168 });
    expect(
      theirs.body.approvals.map((a: { id: string }) => a.id),
    ).not.toContain(approval.id);
  });
});
