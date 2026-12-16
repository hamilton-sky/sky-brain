// A fresh database and auth server with people signed in over the claude.ai flow. Tests only.
import { startAuthTestServer } from "../../testing/auth-harness.ts";
import { closeTestDb, createTestDb } from "../../testing/harness.ts";
import { afterAll, beforeAll, expect } from "vitest";
import { callTool, CIMD_DOCUMENTS, tokensFor } from "./flow.ts";

/** A fresh database and auth server with `names` signed in; `close` stops both. */
export async function startWithPeople(names: string[]) {
  const db = await createTestDb();
  const server = await startAuthTestServer({
    db,
    cimdDocuments: CIMD_DOCUMENTS,
  });
  const tokens = await tokensFor(server, names);
  const close = async () => {
    await server.close();
    await closeTestDb(db);
  };
  return { db, server, tokens, close };
}

/**
 * Starts the server with `names` signed in for the test file, and returns `run(who, tool, args)`
 * (a 200 tool call as that person) and `ownWorkspace(who)` (their first brain's id).
 */
export function usePeople(names: string[]) {
  let mcp: Awaited<ReturnType<typeof startWithPeople>> | undefined;
  beforeAll(async () => {
    mcp = await startWithPeople(names);
  }, 60_000);
  afterAll(async () => {
    await mcp?.close();
  });
  const started = () => mcp!;
  async function run(who: string, name: string, args: Record<string, unknown>) {
    const res = await callTool(
      started().server,
      started().tokens[who]!,
      name,
      args,
    );
    expect(res.status).toBe(200);
    return res;
  }
  async function ownWorkspace(who: string): Promise<string> {
    const me = await run(who, "whoami", {});
    return me.body.workspaces[0].id;
  }
  return { started, run, ownWorkspace };
}
