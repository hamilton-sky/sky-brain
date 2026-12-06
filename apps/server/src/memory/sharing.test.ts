import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  hats,
  invites,
  members,
  memories,
  projects,
} from "@sky-brain/db/schema";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import * as h from "../testing/harness.ts";
import { seedGoal } from "../testing/task-seeds.ts";
import {
  callTool,
  callWhoami,
  CIMD_DOCUMENTS,
  signInAndGetToken,
} from "../mcp/test/flow.ts";

let db: h.Db;
let rest: h.TestServer;
let mcp: AuthTestServer;

beforeAll(async () => {
  db = await h.createTestDb();
  rest = await h.startTestServer({ db });
  mcp = await startAuthTestServer({ db, cimdDocuments: CIMD_DOCUMENTS });
});

afterAll(async () => {
  await rest?.close();
  await mcp?.close();
  if (db) await h.closeTestDb(db);
});

async function signIn(
  subject: string,
  invite?: { id: string; workspaceId: string },
) {
  const account = { subjectId: subject, email: `${subject}@example.test` };
  let session = await signInAndGetToken(mcp, { account });
  if (invite) {
    const accepted = await session.browser.request(
      `/api/v1/me/invites/${invite.id}/accept`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      },
    );
    expect(accepted.status).toBe(200);
    session = await signInAndGetToken(mcp, {
      account,
      chooseWorkspace: () => Promise.resolve(invite.workspaceId),
    });
  }
  return {
    accessToken: session.accessToken,
    me: await callWhoami(mcp, session.accessToken),
  };
}

it("uses the same current membership for entry lists, search, packets and version history", async () => {
  const owner = await signIn("sharing-owner");
  const workspaceId = owner.me.workspaces[0]!.id;
  const human = rest.as({ kind: "human", user_id: owner.me.user_id });
  const identities = await db
    .insert(hats)
    .values(
      ["alpha", "beta"].map((slug) => ({ workspaceId, slug, name: slug })),
    )
    .returning({ id: hats.id });
  const idA = identities[0]!.id;
  const idB = identities[1]!.id;
  const crossWorkspace = await h.seedWorkspace(db, {
    name: "Unrelated",
    members: [{ userId: "sharing-other-owner", role: "owner" }],
  });

  async function capture(
    title: string,
    identity_id?: string,
    refs: string[] = [],
  ) {
    const response = await human.post("/api/v1/entries", {
      workspace_id: workspaceId,
      kind: "fact",
      title,
      body: "A sharing record",
      refs,
      ...(identity_id ? { identity_id } : {}),
    });
    expect(response.status).toBe(201);
    return response.body.entry.id as string;
  }
  const b = await capture("Sharing Beta", idB);
  const a = await capture("Sharing Alpha", idA, [`entry:${b}`]);
  const legacy = await capture("Sharing historical");
  const { id: self } = await h.seedEntry(db, {
    workspaceId,
    title: "Sharing preferences",
    body: "Some preferences",
    layer: "core",
  });
  const { id: other } = await h.seedEntry(db, {
    workspaceId: crossWorkspace.id,
    title: "Sharing unrelated",
    body: "An unrelated record",
  });
  const update = await human.post(`/api/v1/entries/${a}/versions`, {
    body: "Revised sharing record",
  });
  expect(update.status).toBe(201);
  expect(update.body.entry.refs).toEqual([`entry:${b}`]);

  const { id: projectId } = await h.seedProject(db, {
    workspaceId,
    name: "Sharing project",
    slug: "sharing",
  });
  await db
    .update(projects)
    .set({ hatId: idA })
    .where(eq(projects.id, projectId));
  const { id: goalId } = await seedGoal(db, {
    workspaceId,
    projectId,
    status: "approved",
    approvedBy: owner.me.user_id,
  });
  for (const entryId of [a, b, legacy, self]) {
    const attached = await human.post(`/api/v1/goals/${goalId}/documents`, {
      entry_id: entryId,
    });
    expect(attached.status).toBe(200);
  }

  const invited = [
    { name: "sharing-single", identityIds: [idA], visible: [a] },
    { name: "sharing-multi", identityIds: [idA, idB], visible: [a, b] },
    { name: "sharing-wide", identityIds: null, visible: [a, b, legacy] },
  ];

  function expectedRefs(visible: string[]) {
    return visible.includes(b) ? [`entry:${b}`] : [];
  }

  async function assertViews(
    session: Awaited<ReturnType<typeof signIn>>,
    visible: string[],
  ) {
    const { accessToken, me } = session;
    const agent = rest.as({
      kind: "agent",
      agent_id: "mcp/claude.ai",
      on_behalf_of: me.user_id,
    });
    const search = await agent.get(
      `/api/v1/entries?q=sharing&workspace_id=${workspaceId}`,
    );
    const list = await agent.get(
      `/api/v1/entries?layer=short&workspace_id=${workspaceId}`,
    );
    const mcpSearch = await callTool(mcp, accessToken, "search", {
      q: "sharing",
      workspace_id: workspaceId,
    });
    const packet = await agent.get(
      `/api/v1/entries/context?q=sharing&workspace_id=${workspaceId}`,
    );
    const mcpPacket = await callTool(mcp, accessToken, "context", {
      q: "sharing",
      workspace_id: workspaceId,
    });
    expect(mcpSearch.isError).toBe(false);
    expect(mcpPacket.isError).toBe(false);
    expect(list.status).toBe(200);
    expect(search.status).toBe(200);
    expect(packet.status).toBe(200);
    expect(
      list.body.entries.map((entry: { id: string }) => entry.id).sort(),
    ).toEqual(visible.filter((id) => id !== self).sort());
    for (const entries of [search.body.entries, mcpSearch.body.entries]) {
      expect(entries.map((entry: { id: string }) => entry.id).sort()).toEqual(
        [...visible].sort(),
      );
      if (visible.includes(a)) {
        expect(
          entries.find((entry: { id: string }) => entry.id === a).refs,
        ).toEqual(expectedRefs(visible));
      }
    }
    for (const context of [packet.body.context, mcpPacket.body.context]) {
      expect(
        [...context.about_me, ...context.relevant]
          .map((entry: { id: string }) => entry.id)
          .sort(),
      ).toEqual([...visible].sort());
    }
    if (visible.includes(a)) {
      const restGoal = await agent.get(`/api/v1/goals/${goalId}`);
      const mcpGoal = await callTool(mcp, accessToken, "get_goal", {
        goal_id: goalId,
      });
      expect(restGoal.status).toBe(200);
      expect(mcpGoal.isError).toBe(false);
      for (const documents of [
        restGoal.body.documents,
        mcpGoal.body.documents,
      ]) {
        expect(
          documents.map((doc: { entry_id: string }) => doc.entry_id).sort(),
        ).toEqual([...visible].sort());
      }
    }
    for (const id of [a, b, legacy, self, other]) {
      const direct = await agent.get(`/api/v1/entries/${id}`);
      const tool = await callTool(mcp, accessToken, "get", { entry_id: id });
      const allowed = visible.includes(id);
      expect(direct.status).toBe(allowed ? 200 : 404);
      expect(tool.isError).toBe(!allowed);
      if (allowed) {
        expect(direct.body.entry.id).toBe(id);
        expect(tool.body.entry.id).toBe(id);
        if (id === a) {
          expect(tool.body.entry.refs).toEqual(expectedRefs(visible));
          expect(direct.body.entry.refs).toEqual(expectedRefs(visible));
          for (const version of direct.body.versions) {
            expect(version).not.toHaveProperty("refs");
          }
        }
        expect(direct.body.versions).toHaveLength(id === a ? 2 : 1);
        expect(tool.body.versions).toEqual(direct.body.versions);
      }
    }
  }

  for (const invite of invited) {
    const [invitation] = await db
      .insert(invites)
      .values({
        workspaceId,
        email: `${invite.name}@example.test`,
        role: "viewer",
        invitedBy: owner.me.user_id,
        identityIds: invite.identityIds,
      })
      .returning();
    const session = await signIn(invite.name, invitation);
    await assertViews(session, invite.visible);
    if (invite.name === "sharing-single") {
      await db
        .update(members)
        .set({ identityIds: [idB] })
        .where(
          and(
            eq(members.userId, session.me.user_id),
            eq(members.workspaceId, workspaceId),
          ),
        );
      await assertViews(session, [b]);
    }
  }
  await assertViews(owner, [a, b, legacy, self]);
});

it("withdraws approval details and decision access when the requester changes identity scope", async () => {
  const owner = await signIn("approval-sharing-owner");
  const workspaceId = owner.me.workspaces[0]!.id;
  const identities = await db
    .insert(hats)
    .values(
      ["team", "personal"].map((slug) => ({ workspaceId, slug, name: slug })),
    )
    .returning({ id: hats.id });
  const authorEmail = "approval-sharing-editor@example.test";
  const [invitation] = await db
    .insert(invites)
    .values({
      workspaceId,
      email: authorEmail,
      role: "editor",
      invitedBy: owner.me.user_id,
      identityIds: [identities[0]!.id],
    })
    .returning();
  const requester = await signIn("approval-sharing-editor", invitation);
  const reference = await callTool(mcp, requester.accessToken, "capture", {
    workspace_id: workspaceId,
    kind: "fact",
    title: "Team export notes",
    body: "The export is read offline.",
    summary: "Offline export",
  });
  expect(reference.isError).toBe(false);
  const captured = await callTool(mcp, requester.accessToken, "capture", {
    workspace_id: workspaceId,
    kind: "decision",
    title: "Team export format",
    body: "Use CSV for the export.",
    summary: "Use CSV",
    refs: [`entry:${reference.body.entry.id}`],
  });
  expect(captured.isError).toBe(false);
  const id = captured.body.entry.id as string;
  const request = await callTool(
    mcp,
    requester.accessToken,
    "request_approval",
    {
      reason: "Review the team's export format",
      items: [{ id, kind: "entry" }],
    },
  );
  expect(request.isError).toBe(false);
  const requestId = request.body.approval.id as string;
  const status = () =>
    callTool(mcp, requester.accessToken, "approval_status", { id: requestId });
  expect((await status()).body.approval.items[0].title).toBe(
    "Team export format",
  );

  await db
    .update(members)
    .set({ identityIds: [identities[1]!.id] })
    .where(
      and(
        eq(members.userId, requester.me.user_id),
        eq(members.workspaceId, workspaceId),
      ),
    );
  const afterRevocation = await status();
  expect(afterRevocation.isError).toBe(true);
  expect(JSON.stringify(afterRevocation.body)).not.toContain("export format");
  const human = rest.as({ kind: "human", user_id: requester.me.user_id });
  expect(
    (await human.post(`/api/v1/approvals/${requestId}/approve`, {})).status,
  ).toBe(404);
});

it.each([1, 2])(
  "offers notebooks for an editor with %i identities",
  async (count) => {
    const owner = await signIn(`picker-owner-${count}`);
    const workspaceId = owner.me.workspaces[0]!.id;
    const identities = await db
      .insert(hats)
      .values(
        ["alpha", "beta"]
          .slice(0, count)
          .map((slug) => ({ workspaceId, slug, name: slug })),
      )
      .returning({ id: hats.id });
    const notebooks = await db
      .insert(memories)
      .values(
        identities.map(({ id }) => ({
          workspaceId,
          hatId: id,
          layer: "long" as const,
          name: "Review notebook",
        })),
      )
      .returning({ id: memories.id });
    const subject = `scoped-editor-${count}`;
    const [invitation] = await db
      .insert(invites)
      .values({
        workspaceId,
        email: `${subject}@example.test`,
        invitedBy: owner.me.user_id,
        role: "editor",
        identityIds: identities.map(({ id }) => id),
      })
      .returning();
    const editor = await signIn(subject, invitation);
    const capture = await callTool(mcp, editor.accessToken, "capture", {
      workspace_id: workspaceId,
      kind: "decision",
      title: "Choose the export format",
      body: "The export format is CSV.",
      summary: "Export CSV",
      ...(count > 1 ? { identity: "alpha" } : {}),
    });
    expect(capture.isError, JSON.stringify(capture.body)).toBe(false);
    const request = await callTool(
      mcp,
      editor.accessToken,
      "request_approval",
      {
        reason: "Keep the export format",
        items: [{ kind: "entry", id: capture.body.entry.id }],
      },
    );
    expect(request.isError).toBe(false);
    const shown = await rest
      .as({ kind: "human", user_id: editor.me.user_id })
      .get(`/api/v1/approvals/${request.body.approval.id}`);
    expect(shown.status).toBe(200);
    expect(
      shown.body.approval.targets
        .map((target: { id: string }) => target.id)
        .sort(),
    ).toEqual(notebooks.map((notebook) => notebook.id).sort());
  },
);
