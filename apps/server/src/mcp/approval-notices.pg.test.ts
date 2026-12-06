import { randomUUID } from "node:crypto";
import { closeDb, createPostgresDb } from "@sky-brain/db/client";
import { approvalRequests } from "@sky-brain/db/schema";
import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import {
  CIMD_DOCUMENTS,
  callTool,
  mcpPost,
  rpcResult,
  signInAndGetToken,
} from "./test/flow.ts";

it("preserves approved and acknowledged state across servers and concurrent PostgreSQL calls", async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is required.");
  const sharedDb = createPostgresDb(url);
  const accountId = randomUUID();
  const authSchema = `notice_test_${accountId.replaceAll("-", "")}`;
  const isolatedUrl = new URL(url);
  const pgOptions = isolatedUrl.searchParams.get("options");
  isolatedUrl.searchParams.set(
    "options",
    [pgOptions, `-csearch_path=${authSchema},public`].filter(Boolean).join(" "),
  );
  const db = createPostgresDb(isolatedUrl.href);
  const account = { subjectId: accountId, email: `${accountId}@example.test` };
  const options = {
    db,
    cimdDocuments: CIMD_DOCUMENTS,
    authSecret: "approval-notice-fixture-secret-only",
  };
  let server: AuthTestServer | undefined;
  try {
    // Restarted servers share this run's keyring. Other fixtures may use a different secret.
    await sharedDb.execute(sql`create schema ${sql.identifier(authSchema)}`);
    await sharedDb.execute(
      sql`create table ${sql.identifier(authSchema)}.jwks (like public.jwks including all)`,
    );
    server = await startAuthTestServer(options);
    const { accessToken, browser } = await signInAndGetToken(server, {
      account,
    });
    const captured = await callTool(server, accessToken, "capture", {
      kind: "decision",
      title: "Use the quarter start",
      summary: "Budget begins on the first day of the quarter.",
      body: "Calculate the budget from the first day of each quarter.",
    });
    expect(captured.isError).toBe(false);
    const entryId = captured.body.entry.id as string;
    const asked = await callTool(server, accessToken, "request_approval", {
      items: [{ kind: "entry", id: entryId }],
      reason: "Review the fiscal calendar.",
    });
    expect(asked.isError).toBe(false);
    const requestId = asked.body.approval.id as string;
    const reviewed = await browser.request(
      `/api/v1/approvals/${requestId}/approve`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: [{ id: entryId, action: "approve" }] }),
      },
    );
    expect(reviewed.status).toBe(200);
    await server.close();
    server = undefined;
    server = await startAuthTestServer(options);

    const { accessToken: resumed } = await signInAndGetToken(server, {
      account,
    });
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const response = await mcpPost(server!, resumed, "tools/call", {
        name,
        arguments: args,
      });
      const { result } = rpcResult(response);
      expect(response.status).toBe(200);
      expect(result.isError, JSON.stringify(result)).not.toBe(true);
      return result;
    };
    const expected = {
      approval_notices: [{ request_id: requestId, status: "approved" }],
    };
    const both = await Promise.all([call("whoami"), call("whoami")]);
    for (const result of both) {
      expect(JSON.parse(result.content![1]!.text)).toEqual(expected);
    }
    const ack = () => call("ack_approval_notice", { request_id: requestId });
    const [first, second] = await Promise.all([ack(), ack()]);
    expect(first).toEqual(second);
    expect(first.structuredContent).toEqual({ ok: true });
    const [receipt] = await db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.id, requestId));
    expect(receipt?.noticeAcknowledgedAt).toBeInstanceOf(Date);
    await server.close();
    server = undefined;
    server = await startAuthTestServer(options);
    const { accessToken: again } = await signInAndGetToken(server, { account });
    const response = await mcpPost(server, again, "tools/call", {
      name: "whoami",
      arguments: {},
    });
    expect(rpcResult(response).result.content).toHaveLength(1);
  } finally {
    try {
      await server?.close();
      await closeDb(db);
      await sharedDb.execute(
        sql`drop table if exists ${sql.identifier(authSchema)}.jwks`,
      );
      await sharedDb.execute(
        sql`drop schema if exists ${sql.identifier(authSchema)}`,
      );
    } finally {
      await closeDb(sharedDb);
    }
  }
}, 60_000);
