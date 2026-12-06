// Signing writes by role (D69): an app the person allowed several roles signs each write with the
// role its call names; a role it was not allowed, or another person's, is refused; an app with
// no roles may sign as any of its person's own roles.
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  agentProfiles,
  auditLog,
  entries,
  hats,
  memories,
  user,
} from "@sky-brain/db/schema";
import {
  startAuthTestServer,
  type Browser,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import {
  closeTestDb,
  createTestDb,
  seedWorkspace,
  type Db,
} from "../testing/harness.ts";
import { bindHat } from "@sky-brain/board/agents/hats";
import { createProfile, setAppRoles } from "@sky-brain/board/agents/profiles";
import {
  CIMD_DOCUMENTS,
  CLAUDE_AI_CLIENT,
  callTool,
  callWhoami,
  decodeJwt,
  listTools,
  signInAndGetToken,
  toolResult,
} from "./test/flow.ts";

let db: Db;
let server: AuthTestServer;
let token: string;
let browser: Browser;
let sub: string;
const ids: Record<string, string> = {};

const note = (title: string, role?: string) => ({
  kind: "fact",
  title,
  body: `${title}.`,
  summary: `A note: ${title}.`,
  ...(role ? { role } : {}),
});

async function authorOf(title: string) {
  const rows = await db
    .select({ author: entries.author })
    .from(entries)
    .where(eq(entries.title, title));
  return rows.map((r) => r.author);
}

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({ db, cimdDocuments: CIMD_DOCUMENTS });
  const signedIn = await signInAndGetToken(server, {
    account: {
      subjectId: "subject-ann",
      email: "ann@example.test",
      firstName: "ann",
    },
  });
  token = signedIn.accessToken;
  browser = signedIn.browser;
  sub = decodeJwt(token).sub as string;
  const profiles = [
    ["secretary", "Secretary", "steward"],
    ["librarian", "Librarian", "steward"],
    ["builder", "Builder", "worker"],
  ] as const;
  for (const [index, [slug, name, kind]] of profiles.entries()) {
    ids[slug] = (await createProfile(db, sub, {
      slug,
      display_name: name,
      kind,
    }))!.id;
    await db
      .update(agentProfiles)
      .set({ createdAt: new Date(Date.UTC(2026, 0, index + 1)) })
      .where(eq(agentProfiles.id, ids[slug]));
  }
  // Someone else's role, with a slug Ann does not have.
  await db
    .insert(user)
    .values({ id: "bob", name: "Bob", email: "bob@example.test" });
  await createProfile(db, "bob", {
    slug: "spy",
    display_name: "Spy",
    kind: "worker",
  });
}, 60_000);

afterAll(async () => {
  if (server) await server.close();
  if (db) await closeTestDb(db);
});

describe("an app with several roles (D69)", () => {
  beforeAll(async () => {
    expect(
      await setAppRoles(db, sub, CLAUDE_AI_CLIENT, [
        ids.secretary!,
        ids.librarian!,
      ]),
    ).toBe("bound");
  });

  it("whoami lists its roles, with no fixed one, and the menu offers only them", async () => {
    const me = await callWhoami(server, token);
    expect(me.agent?.agent_id).toBe("mcp/claude.ai.test");
    expect(me.agent?.profile).toBeNull();
    expect(me.agent?.roles.map((r) => r.slug)).toEqual([
      "secretary",
      "librarian",
    ]);
    expect(me.menu?.keepers.map((k) => k.slug)).toEqual([
      "secretary",
      "librarian",
    ]);
    expect(me.menu?.no_identity).toEqual([]);
    expect(me.menu?.suggested).toBeNull();
  });

  it("signs each write with the role it names, and with the app when it names none", async () => {
    const a = await callTool(
      server,
      token,
      "capture",
      note("Filed", "librarian"),
    );
    expect(a.isError).toBe(false);
    const b = await callTool(
      server,
      token,
      "capture",
      note("Triaged", "secretary"),
    );
    expect(b.isError).toBe(false);
    const c = await callTool(server, token, "capture", note("Unsigned"));
    expect(c.isError).toBe(false);
    expect(await authorOf("Filed")).toEqual(["mcp/claude.ai.test/librarian"]);
    expect(await authorOf("Triaged")).toEqual(["mcp/claude.ai.test/secretary"]);
    expect(await authorOf("Unsigned")).toEqual(["mcp/claude.ai.test"]);
  });

  it("reads mixed approval outcomes with the original signing role", async () => {
    const call = (name: string, args: Record<string, unknown>) =>
      callTool(server, token, name, args);
    const role = "librarian";
    const items = [];
    for (const title of ["Approved note", "Rejected note", "Skipped note"]) {
      const result = await call("capture", note(title, role));
      expect(result.isError).toBe(false);
      items.push({ kind: "entry", id: result.body.entry.id as string });
    }
    const request = await call("request_approval", {
      items,
      reason: "Review the notes",
      role,
    });
    expect(request.isError).toBe(false);
    const id = request.body.approval.id as string;

    const decision = await browser.request(`/api/v1/approvals/${id}/approve`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          { id: items[0]!.id, action: "approve" },
          { id: items[1]!.id, action: "reject" },
        ],
      }),
    });
    expect(decision.status).toBe(200);

    const status = await call("approval_status", { id, role });
    expect(status.isError).toBe(false);
    expect(status.body.approval.items).toMatchObject([
      { outcome: "approved" },
      { outcome: "rejected", title: "(not available)", memory_id: null },
      { outcome: "skipped" },
    ]);
    const list = await call("list_approvals", { role });
    expect(list.isError).toBe(false);
    expect(list.body.approvals).toContainEqual(status.body.approval);
    for (const tool of ["approval_status", "list_approvals"]) {
      const refused = await call(tool, {
        id,
        role: "builder",
      });
      expect(refused.isError).toBe(true);
      expect(refused.body).toMatchObject({
        error: { code: "role_not_allowed" },
      });
    }

    const events = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, id));
    expect(
      events.find((event) => event.action === "approval.request")?.details,
    ).toMatchObject({
      requester_client_id: CLAUDE_AI_CLIENT,
      requester_profile_id: ids.librarian,
    });
    expect(JSON.stringify([status.body, list.body])).not.toContain(
      CLAUDE_AI_CLIENT,
    );
  });

  it("refuses a role the app was not allowed, and writes nothing", async () => {
    const res = await callTool(
      server,
      token,
      "capture",
      note("Built", "builder"),
    );
    expect(res.isError).toBe(true);
    expect(res.body).toMatchObject({ error: { code: "role_not_allowed" } });
    expect(await authorOf("Built")).toEqual([]);
    const load = await callTool(server, token, "role", { slug: "builder" });
    expect(load.isError).toBe(true);
    const ok = await callTool(server, token, "role", { slug: "librarian" });
    expect(ok.isError).toBe(false);
    expect(JSON.stringify(ok.body)).toContain('role: \\"librarian\\"');
  });
});

describe("an app with no roles set", () => {
  beforeAll(async () => {
    expect(await setAppRoles(db, sub, CLAUDE_AI_CLIENT, [])).toBe("unbound");
  });

  it("may sign as any of its person's roles", async () => {
    const res = await callTool(
      server,
      token,
      "capture",
      note("Planned", "builder"),
    );
    expect(res.isError).toBe(false);
    expect(await authorOf("Planned")).toEqual(["mcp/claude.ai.test/builder"]);
  });

  it("never as another person's role, or a role nobody has", async () => {
    for (const role of ["spy", "ghost"]) {
      const res = await callTool(
        server,
        token,
        "capture",
        note(`As ${role}`, role),
      );
      expect(res.isError).toBe(true);
      expect(res.body).toMatchObject({ error: { code: "no_such_role" } });
      expect(await authorOf(`As ${role}`)).toEqual([]);
    }
  });

  it("a role grants no rights: a board write signed by a role is still an agent's draft", async () => {
    const me = await callWhoami(server, token);
    const made = await callTool(server, token, "create_project", {
      workspace_id: me.workspaces[0]!.id,
      name: "Roles",
    });
    expect(made.isError).toBe(false);
    const project = made.body.project.id as string;
    const goal = await callTool(server, token, "propose_goal", {
      project_id: project,
      title: "Signed goal",
      body: "Done when signed.",
      role: "builder",
    });
    expect(goal.isError).toBe(false);
    expect(goal.body.goal).toMatchObject({
      status: "draft",
      author_kind: "agent",
      author: "mcp/claude.ai.test/builder",
    });
  });
});

describe("tools/list", () => {
  it("offers role on writes and approval reads", async () => {
    const tools = await listTools(server, token);
    const has = (name: string) =>
      "role" in
      (tools.find((t) => t.name === name)!.inputSchema.properties ?? {});
    for (const signable of [
      "capture",
      "comment",
      "propose_goal",
      "report_task",
      "approval_status",
      "list_approvals",
    ]) {
      expect(has(signable)).toBe(true);
    }
    for (const read of ["search", "context", "get_goal", "whoami"]) {
      expect(has(read)).toBe(false);
    }
  });
});

it("projects only readable skills and a readable last write for a bound identity", async () => {
  const workspaceId = (await callWhoami(server, token)).workspaces[0]!.id;
  const [work, other] = await db
    .insert(hats)
    .values([
      { workspaceId, slug: "work", name: "Work" },
      { workspaceId, slug: "other", name: "Other" },
    ])
    .returning();
  const slug = "scoped-builder";
  await createProfile(db, sub, {
    slug,
    display_name: "Scoped Builder",
    kind: "worker",
  });

  const separate = await seedWorkspace(db, { name: "Separate" });
  const [visibleMemory, otherMemory, separateMemory] = await db
    .insert(memories)
    .values([
      { workspaceId, hatId: work!.id, layer: "long", name: "Work procedures" },
      {
        workspaceId,
        hatId: other!.id,
        layer: "long",
        name: "Other procedures",
      },
      { workspaceId: separate.id, layer: "long", name: "Separate procedures" },
    ])
    .returning();
  const latestVisible = new Date("2026-01-01T12:00:00Z");
  const [visible, hidden, held, outside] = await db
    .insert(entries)
    .values(
      [visibleMemory!, otherMemory!, visibleMemory!, separateMemory!].map(
        (memory, index): typeof entries.$inferInsert => ({
          workspaceId: memory.workspaceId,
          memoryId: memory.id,
          layer: "long",
          kind: "fact",
          trust: index === 2 ? "quarantined" : "approved",
          title: "Procedure",
          body: "Procedure body.",
          summary: "Procedure summary.",
          summarySource: "writer",
          memoryType: "procedural",
          forAgent: slug,
          authorKind: "agent",
          author: `mcp/claude.ai.test/${slug}`,
          onBehalfOf: sub,
          source: "agent",
          quarantinedBecause: index === 2 ? "seed" : null,
          createdAt: new Date(latestVisible.getTime() + index * 86_400_000),
        }),
      ),
    )
    .returning({ id: entries.id });

  expect(await bindHat(db, sub, workspaceId, CLAUDE_AI_CLIENT, work!.id)).toBe(
    "bound",
  );
  try {
    expect(
      (await callTool(server, token, "get", { entry_id: visible!.id })).isError,
    ).toBe(false);
    for (const entry of [hidden!, held!, outside!]) {
      expect(
        (await callTool(server, token, "get", { entry_id: entry.id })).isError,
      ).toBe(true);
    }
    expect(await toolResult(server, token, "role", { slug })).toMatchObject({
      role: {
        skills: [
          {
            id: visible!.id,
            title: "Procedure",
            summary: "Procedure summary.",
          },
        ],
        last_write_at: latestVisible.toISOString(),
      },
    });
  } finally {
    await bindHat(db, sub, workspaceId, CLAUDE_AI_CLIENT, null);
  }
});
