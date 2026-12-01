// Signing writes by role (D69): an app the person allowed several roles signs each write with the
// role its call names; a role it was not allowed, or another person's, is refused; an app with
// no roles may sign as any of its person's own roles; read tools take no role.
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entries, user } from "@sky-brain/db/schema";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../testing/auth-harness.ts";
import { closeTestDb, createTestDb, type Db } from "../testing/harness.ts";
import { createProfile, setAppRoles } from "@sky-brain/board/agents/profiles";
import {
  CIMD_DOCUMENTS,
  CLAUDE_AI_CLIENT,
  callTool,
  callWhoami,
  decodeJwt,
  listTools,
  tokensFor,
} from "./test/flow.ts";

let db: Db;
let server: AuthTestServer;
let token: string;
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
  token = (await tokensFor(server, ["ann"])).ann!;
  sub = decodeJwt(token).sub as string;
  for (const [slug, name, kind] of [
    ["secretary", "Secretary", "steward"],
    ["librarian", "Librarian", "steward"],
    ["builder", "Builder", "worker"],
  ] as const) {
    ids[slug] = (await createProfile(db, sub, {
      slug,
      display_name: name,
      kind,
    }))!.id;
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
  it("offers role on write tools only", async () => {
    const tools = await listTools(server, token);
    const has = (name: string) =>
      "role" in
      (tools.find((t) => t.name === name)!.inputSchema.properties ?? {});
    for (const write of ["capture", "comment", "propose_goal", "report_task"]) {
      expect(has(write)).toBe(true);
    }
    for (const read of ["search", "context", "get_goal", "whoami"]) {
      expect(has(read)).toBe(false);
    }
  });
});
