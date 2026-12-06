import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  approvalRequests,
  entries,
  hats,
  members,
  user,
} from "@sky-brain/db/schema";
import { bindHat } from "@sky-brain/board/agents/hats";
import { createProfile, setAppRoles } from "@sky-brain/board/agents/profiles";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import {
  CLAUDE_AI_CLIENT,
  CIMD_DOCUMENTS,
  cimdDocument,
  expectChallenge,
  listTools,
  mcpInitialize,
  mcpPost,
  rpcResult,
  signInAndGetToken,
} from "./test/flow.ts";

const sameHostClient = new URL("different-client.json", CLAUDE_AI_CLIENT).href;
const callback = "http://localhost:1455/auth/callback";
const documents = {
  ...CIMD_DOCUMENTS,
  [sameHostClient]: cimdDocument(sameHostClient, "Second app", [callback]),
};

let db: Db;
let server: AuthTestServer;

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({ db, cimdDocuments: documents });
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await closeTestDb(db);
});

const accountFor = (name: string) => ({
  subjectId: name,
  email: `${name}@example.test`,
});

function notices(result: ReturnType<typeof rpcResult>["result"]) {
  const additional = result.content?.slice(1) ?? [];
  if (additional.length === 0) return [];
  expect(additional).toHaveLength(1);
  expect(additional[0]?.type).toBe("text");
  return JSON.parse(additional[0]!.text).approval_notices;
}

async function invoke(
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const response = await mcpPost(server, token, "tools/call", {
    name,
    arguments: args,
  });
  expect(response.status).toBe(200);
  const { result } = rpcResult(response);
  return result;
}

async function call(
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const result = await invoke(token, name, args);
  expect(result.isError, JSON.stringify(result)).not.toBe(true);
  return result;
}

async function capture(token: string, label: string, signing = {}) {
  const output = await call(token, "capture", {
    kind: "decision",
    title: label,
    summary: label,
    body: label,
    ...signing,
  });
  return (
    output.structuredContent as { entry: { id: string; workspace_id: string } }
  ).entry;
}

async function request(token: string, ids: string[], signing = {}) {
  const output = await call(token, "request_approval", {
    items: ids.map((id) => ({ kind: "entry", id })),
    reason: "Human review",
    ...signing,
  });
  return (output.structuredContent as { approval: { id: string } }).approval.id;
}

async function decide(
  browser: Awaited<ReturnType<typeof signInAndGetToken>>["browser"],
  id: string,
  items: { id: string; action: "approve" | "reject" }[],
) {
  return browser.request(`/api/v1/approvals/${id}/approve`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items }),
  });
}

it("appends a human decision to the next ordinary tool result in a fresh session", async () => {
  const account = {
    subjectId: "approval-notice",
    email: "approval-notice@example.test",
  };
  const { accessToken, browser } = await signInAndGetToken(server, { account });
  const baseline = await call(accessToken, "whoami");
  const captured = await call(accessToken, "capture", {
    kind: "decision",
    title: "Use UTC timestamps",
    summary: "Store audit timestamps in UTC.",
    body: "Use the same reference for all audit timestamps.",
  });
  const { entry } = captured.structuredContent as { entry: { id: string } };
  const requested = await call(accessToken, "request_approval", {
    items: [{ kind: "entry", id: entry.id }],
    reason: "Review the timestamp convention.",
  });
  const { approval } = requested.structuredContent as {
    approval: { id: string };
  };
  expect(await call(accessToken, "whoami")).toEqual(baseline);

  const decision = await browser.request(
    `/api/v1/approvals/${approval.id}/approve`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: [{ id: entry.id, action: "approve" }] }),
    },
  );
  expect(decision.status).toBe(200);

  const { accessToken: freshToken } = await signInAndGetToken(server, {
    account,
  });
  expect((await mcpInitialize(server, freshToken)).status).toBe(200);
  const delivered = await call(freshToken, "whoami");
  expect(delivered).toEqual({
    ...baseline,
    content: [
      ...baseline.content!,
      {
        type: "text",
        text: JSON.stringify({
          approval_notices: [{ request_id: approval.id, status: "approved" }],
        }),
      },
    ],
  });
  expect(
    await Promise.all([call(freshToken, "whoami"), call(freshToken, "whoami")]),
  ).toEqual([delivered, delivered]);
  expect(
    (await listTools(server, freshToken)).some(
      ({ name }) => name === "ack_approval_notice",
    ),
  ).toBe(true);
  const itemDetails = await call(freshToken, "approval_status", {
    id: approval.id,
  });
  expect(itemDetails.structuredContent).toMatchObject({
    approval: { items: [{ id: entry.id, outcome: "approved" }] },
  });
  expect(notices(itemDetails)).toEqual(notices(delivered));
  const acknowledged = await call(freshToken, "ack_approval_notice", {
    request_id: approval.id,
  });
  expect(
    await call(freshToken, "ack_approval_notice", { request_id: approval.id }),
  ).toEqual(acknowledged);
  expect(await call(freshToken, "whoami")).toEqual(baseline);
}, 30_000);

it("preserves custom and write results, with mixed and rejected decisions scoped to the OAuth registration", async () => {
  const account = accountFor("notice-mixed");
  const { accessToken: token, browser } = await signInAndGetToken(server, {
    account,
  });
  const { accessToken: other } = await signInAndGetToken(server, {
    account,
    clientId: sameHostClient,
    redirectUri: callback,
  });
  const book = await call(token, "book", { id: "errors" });
  const first = await capture(token, "Keep the calendar");
  const second = await capture(token, "Remove the duplicate calendar");
  const mixed = await request(token, [first.id, second.id]);
  expect(
    (
      await decide(browser, mixed, [
        { id: first.id, action: "approve" },
        { id: second.id, action: "reject" },
      ])
    ).status,
  ).toBe(200);
  const expected = [{ request_id: mixed, status: "approved" }];
  const bookAfter = await call(token, "book", { id: "errors" });
  expect(notices(bookAfter)).toEqual(expected);
  expect({ ...bookAfter, content: bookAfter.content?.slice(0, 1) }).toEqual(
    book,
  );

  const status = await call(token, "approval_status", { id: mixed });
  expect(status.structuredContent).toMatchObject({
    approval: { items: [{ outcome: "approved" }, { outcome: "rejected" }] },
  });
  const list = await call(token, "list_approvals");
  expect(list.structuredContent).toMatchObject({
    approvals: [{ id: mixed }],
  });
  expect(notices(list)).toEqual(expected);
  const otherStatus = await invoke(other, "approval_status", { id: mixed });
  expect(otherStatus.isError).toBe(true);
  expect(notices(otherStatus)).toEqual([]);
  const otherList = await call(other, "list_approvals");
  expect(otherList.structuredContent).toEqual({ approvals: [] });
  expect(notices(otherList)).toEqual([]);
  expect(
    await call(other, "ack_approval_notice", { request_id: mixed }),
  ).toEqual(
    await call(other, "ack_approval_notice", { request_id: randomUUID() }),
  );

  const title = "A separate write";
  const payload = { kind: "fact", title, summary: title, body: title };
  const write = await call(token, "capture", payload);
  expect(notices(write)).toEqual(expected);
  expect(write.content?.[0]?.text).toBe(
    JSON.stringify(write.structuredContent),
  );
  expect(
    await db.select().from(entries).where(eq(entries.title, title)),
  ).toHaveLength(1);
  await call(token, "ack_approval_notice", { request_id: mixed });

  const third = await capture(token, "Discard this calendar");
  const rejected = await request(token, [third.id]);
  expect(
    (await decide(browser, rejected, [{ id: third.id, action: "reject" }]))
      .status,
  ).toBe(200);
  expect(notices(await call(token, "whoami"))).toEqual([
    { request_id: rejected, status: "rejected" },
  ]);
  const { accessToken: anotherPerson } = await signInAndGetToken(server, {
    account: accountFor("notice-unrelated"),
  });
  expect(notices(await call(anotherPerson, "whoami"))).toEqual([]);
}, 60_000);

it("uses the actual role and lens while preserving the actor of a notice-only read", async () => {
  const { accessToken: token, browser } = await signInAndGetToken(server, {
    account: accountFor("notice-role-lens"),
  });
  const who = await call(token, "whoami");
  const {
    user_id: person,
    workspaces: [{ id: workspaceId }],
  } = who.structuredContent as {
    user_id: string;
    workspaces: [{ id: string }];
  };
  const roles = await Promise.all(
    ["planner", "editor"].map((slug) =>
      createProfile(db, person, { slug, display_name: slug, kind: "worker" }),
    ),
  );
  const [planner, editor] = roles.map((role) => role!.id);
  expect(
    await setAppRoles(db, person, CLAUDE_AI_CLIENT, [planner!, editor!]),
  ).toBe("bound");
  const [identity] = await db
    .insert(hats)
    .values({ workspaceId, slug: "review", name: "Review" })
    .returning();

  const unbound = await capture(token, "Role only");
  const byRole = await request(token, [unbound.id], { role: "planner" });
  expect(
    (await decide(browser, byRole, [{ id: unbound.id, action: "approve" }]))
      .status,
  ).toBe(200);
  const app = await call(token, "whoami");
  expect(notices(app)).toEqual([]);
  const selected = await call(token, "whoami", { notice_role: "planner" });
  expect(notices(selected)).toEqual([
    { request_id: byRole, status: "approved" },
  ]);
  expect(selected.structuredContent).toEqual(app.structuredContent);
  expect(
    notices(await call(token, "whoami", { notice_role: "editor" })),
  ).toEqual([]);

  const scoped = await capture(token, "Role and lens", {
    identity: identity!.slug,
  });
  const byLens = await request(token, [scoped.id], {
    role: "planner",
    identity: identity!.slug,
  });
  expect(
    (await decide(browser, byLens, [{ id: scoped.id, action: "approve" }]))
      .status,
  ).toBe(200);
  const matching = {
    notice_role: "planner",
    hat: identity!.slug,
    entry_id: scoped.id,
  };
  expect(notices(await call(token, "get", matching))).toEqual([
    { request_id: byLens, status: "approved" },
  ]);
  expect(
    notices(
      await call(token, "approval_status", {
        id: byLens,
        identity: identity!.slug,
        role: "planner",
      }),
    ),
  ).toEqual([{ request_id: byLens, status: "approved" }]);
  await call(token, "ack_approval_notice", {
    request_id: byLens,
    role: "planner",
  });
  expect(notices(await call(token, "get", matching))).toHaveLength(1);
  expect(
    await bindHat(db, person, workspaceId, CLAUDE_AI_CLIENT, identity!.id),
  ).toBe("bound");
  expect(
    notices(await call(token, "whoami", { notice_role: "planner" })),
  ).toEqual([{ request_id: byLens, status: "approved" }]);
  const deniedLens = await invoke(token, "ack_approval_notice", {
    request_id: byLens,
    role: "planner",
    identity: "another",
  });
  expect(deniedLens.isError).toBe(true);
  expect(notices(deniedLens)).toEqual([]);
  expect(notices(await call(token, "get", matching))).toHaveLength(1);
  await call(token, "ack_approval_notice", {
    request_id: byLens,
    role: "planner",
    identity: identity!.slug,
  });
  expect(notices(await call(token, "get", matching))).toEqual([]);
  expect(await bindHat(db, person, workspaceId, CLAUDE_AI_CLIENT, null)).toBe(
    "unbound",
  );

  expect(await setAppRoles(db, person, CLAUDE_AI_CLIENT, [editor!])).toBe(
    "bound",
  );
  expect(notices(await call(token, "whoami"))).toEqual([]);
  const refused = await invoke(token, "whoami", { notice_role: "planner" });
  expect(refused.isError).toBe(true);
  expect(notices(refused)).toEqual([]);
  expect(await setAppRoles(db, person, CLAUDE_AI_CLIENT, [planner!])).toBe(
    "bound",
  );
  expect(notices(await call(token, "whoami"))).toEqual([
    { request_id: byRole, status: "approved" },
  ]);
  const { accessToken: other } = await signInAndGetToken(server, {
    account: accountFor("notice-role-name-collision"),
  });
  const otherWho = await call(other, "whoami");
  const {
    user_id: otherPerson,
    workspaces: [{ id: otherWorkspace }],
  } = otherWho.structuredContent as {
    user_id: string;
    workspaces: [{ id: string }];
  };
  await db.insert(hats).values({
    workspaceId: otherWorkspace,
    slug: identity!.slug,
    name: "Other review",
  });
  await db.insert(members).values({
    workspaceId: otherWorkspace,
    userId: person,
    role: "editor",
  });
  const otherRole = await createProfile(db, otherPerson, {
    slug: "planner",
    display_name: "Planner",
    kind: "worker",
  });
  expect(
    await setAppRoles(db, otherPerson, CLAUDE_AI_CLIENT, [otherRole!.id]),
  ).toBe("bound");
  expect(notices(await call(other, "whoami"))).toEqual([]);
  await db
    .delete(members)
    .where(
      and(eq(members.workspaceId, workspaceId), eq(members.userId, person)),
    );
  expectChallenge(server, await mcpInitialize(server, token));
  const { accessToken: otherBrain } = await signInAndGetToken(server, {
    account: accountFor("notice-role-lens"),
  });
  expect(notices(await call(otherBrain, "whoami"))).toEqual([]);
  expect(notices(await invoke(otherBrain, "get", matching))).toEqual([]);
  expect(
    await call(otherBrain, "ack_approval_notice", { request_id: byRole }),
  ).toEqual(
    await call(otherBrain, "ack_approval_notice", { request_id: randomUUID() }),
  );
  const [record] = await db
    .select()
    .from(approvalRequests)
    .where(eq(approvalRequests.id, byRole));
  expect(record?.noticeAcknowledgedAt).toBeNull();
}, 60_000);

it("returns the original successful write if its optional notice lookup fails", async () => {
  const { accessToken: token, browser } = await signInAndGetToken(server, {
    account: accountFor("notice-optional-read"),
  });
  const entry = await capture(
    token,
    "Approved before an optional lookup failure",
  );
  const requestId = await request(token, [entry.id]);
  expect(
    (await decide(browser, requestId, [{ id: entry.id, action: "approve" }]))
      .status,
  ).toBe(200);
  for (const [tool, args] of [
    ["get", { entry_id: randomUUID() }],
    ["ack_approval_notice", { request_id: "invalid-id" }],
  ] as const) {
    const error = await invoke(token, tool, args);
    expect(error.isError).toBe(true);
    expect(notices(error)).toEqual([]);
  }
  const original = db.select.bind(db);
  const thrown = vi
    .spyOn(db, "select")
    .mockImplementation((fields?: Parameters<Db["select"]>[0]) => {
      if (fields && "email" in fields && fields.email === user.email) {
        throw new Error("Whoami unavailable");
      }
      return original(fields!);
    });
  try {
    const result = await invoke(token, "whoami");
    expect(result.isError).toBe(true);
    expect(notices(result)).toEqual([]);
  } finally {
    thrown.mockRestore();
  }
  const select = vi
    .spyOn(db, "select")
    .mockImplementation((fields?: Parameters<Db["select"]>[0]) => {
      if (
        fields &&
        "request" in fields &&
        fields.request === approvalRequests
      ) {
        throw new Error("Notice lookup unavailable");
      }
      return original(fields!);
    });
  const title = "Write during optional delivery failure";
  try {
    const result = await call(token, "capture", {
      kind: "fact",
      title,
      summary: title,
      body: title,
    });
    expect(result.content).toEqual([
      { type: "text", text: JSON.stringify(result.structuredContent) },
    ]);
  } finally {
    select.mockRestore();
  }
  expect(
    await db.select().from(entries).where(eq(entries.title, title)),
  ).toHaveLength(1);
  expect(notices(await call(token, "whoami"))).toEqual([
    { request_id: requestId, status: "approved" },
  ]);
}, 60_000);

it("fills a bounded batch past older requests whose items are no longer visible", async () => {
  const { accessToken: token, browser } = await signInAndGetToken(server, {
    account: accountFor("notice-batch"),
  });
  const eligible = await capture(token, "Visible decision");
  const hidden = await capture(token, "Hidden decision");
  const hiddenRequest = await request(token, [hidden.id]);
  expect(
    (
      await decide(browser, hiddenRequest, [
        { id: hidden.id, action: "approve" },
      ])
    ).status,
  ).toBe(200);
  const [record] = await db
    .select()
    .from(approvalRequests)
    .where(eq(approvalRequests.id, hiddenRequest));
  const base = { ...record!, id: undefined };
  const older = new Date(Date.now() - 86_400_000);
  await db
    .update(approvalRequests)
    .set({ decidedAt: older })
    .where(eq(approvalRequests.id, hiddenRequest));
  await db.insert(approvalRequests).values(
    Array.from({ length: 27 }, () => ({
      ...base,
      decidedAt: older,
    })),
  );
  await db
    .update(entries)
    .set({
      trust: "quarantined",
      quarantinedBecause: "Visibility changed after review.",
    })
    .where(eq(entries.id, hidden.id));

  const time = new Date();
  const rows = await db
    .insert(approvalRequests)
    .values(
      Array.from({ length: 7 }, () => ({
        ...base,
        items: [
          {
            kind: "entry" as const,
            id: eligible.id,
            outcome: "approved" as const,
            pin: "proposed|v1",
          },
        ],
        decidedAt: time,
      })),
    )
    .returning({ id: approvalRequests.id });
  const sorted = rows
    .map(({ id }) => id)
    .sort()
    .map((request_id) => ({ request_id, status: "approved" }));
  expect(notices(await call(token, "whoami"))).toEqual(sorted.slice(0, 5));
  expect(notices(await call(token, "whoami"))).toEqual(sorted.slice(0, 5));
  for (const notice of sorted.slice(0, 5)) {
    await call(token, "ack_approval_notice", { request_id: notice.request_id });
  }
  expect(notices(await call(token, "whoami"))).toEqual(sorted.slice(5));
}, 60_000);

it("only delivers committed human decisions on attributable requests", async () => {
  const { accessToken: token, browser } = await signInAndGetToken(server, {
    account: accountFor("notice-terminal"),
  });
  const pending = await capture(token, "Pending revision");
  await request(token, [pending.id]);
  const expired = await capture(token, "Expired revision");
  const expiredRequest = await request(token, [expired.id]);
  await db
    .update(approvalRequests)
    .set({ expiresAt: new Date(0) })
    .where(eq(approvalRequests.id, expiredRequest));
  expect(
    (
      await decide(browser, expiredRequest, [
        { id: expired.id, action: "approve" },
      ])
    ).status,
  ).toBe(410);
  const superseded = await capture(token, "Superseded revision");
  const supersededRequest = await request(token, [superseded.id]);
  await db
    .update(entries)
    .set({ version: 2 })
    .where(eq(entries.id, superseded.id));
  expect(
    (
      await decide(browser, supersededRequest, [
        { id: superseded.id, action: "approve" },
      ])
    ).status,
  ).toBe(409);
  const legacy = await capture(token, "Legacy revision");
  const response = await browser.request("/api/v1/approvals", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      reason: "Legacy request",
      items: [{ kind: "entry", id: legacy.id }],
    }),
  });
  expect(response.status).toBeLessThan(300);
  const legacyId = response.body.approval.id as string;
  expect(
    (await decide(browser, legacyId, [{ id: legacy.id, action: "approve" }]))
      .status,
  ).toBe(200);
  expect(
    (await call(token, "approval_status", { id: legacyId })).structuredContent,
  ).toMatchObject({ approval: { status: "approved" } });

  const rolledBack = await capture(token, "Rolled back revision");
  const rolledBackRequest = await request(token, [rolledBack.id]);
  const transaction = db.transaction.bind(db);
  const fault = vi
    .spyOn(db, "transaction")
    .mockImplementationOnce((callback, config) =>
      transaction(async (tx) => {
        await callback(tx);
        throw new Error("Simulated transaction rollback");
      }, config),
    );
  try {
    expect(
      (
        await decide(browser, rolledBackRequest, [
          { id: rolledBack.id, action: "approve" },
        ])
      ).status,
    ).toBe(500);
  } finally {
    fault.mockRestore();
  }
  expect(
    (await call(token, "approval_status", { id: rolledBackRequest }))
      .structuredContent,
  ).toMatchObject({ approval: { status: "pending" } });
  expect(notices(await call(token, "whoami"))).toEqual([]);
}, 60_000);
