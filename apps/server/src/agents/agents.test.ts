// `/api/v1/agents` (D25 part 1): only a person manages profiles and bindings, each person sees
// only their own, and an app can be bound only by the person who connected it.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  memories,
  oauthClient,
  oauthConsent,
  user,
} from "@sky-brain/db/schema";
import { and, eq } from "drizzle-orm";
import {
  closeTestDb,
  createTestDb,
  seedWorkspace,
  startTestServer,
  type Db,
  type TestServer,
} from "../testing/harness.ts";

let db: Db;
let server: TestServer;

const APP = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const OTHER_APP = "https://other.test/client.json";
const human = (user_id: string) => ({ kind: "human" as const, user_id });
const agent = (on_behalf_of: string) => ({
  kind: "agent" as const,
  agent_id: "mcp/claude.ai",
  on_behalf_of,
});

async function seedPersonWithApp(id: string, clientId: string) {
  await db
    .insert(user)
    .values({ id, name: id, email: `${id}@example.test` })
    .onConflictDoNothing();
  await db
    .insert(oauthClient)
    .values({
      id: `client-${clientId}`,
      clientId,
      name: "Claude",
      redirectUris: ["https://claude.ai/api/mcp/auth_callback"],
    })
    .onConflictDoNothing();
  const now = new Date();
  await db.insert(oauthConsent).values({
    id: `consent-${id}-${clientId}`,
    clientId,
    userId: id,
    scopes: ["openid", "brain:read"],
    createdAt: now,
    updatedAt: now,
  });
}

beforeAll(async () => {
  db = await createTestDb();
  server = await startTestServer({ db });
  await seedPersonWithApp("ann", APP);
  await seedPersonWithApp("bob", OTHER_APP);
}, 60_000);

afterAll(async () => {
  if (server) await server.close();
  if (db) await closeTestDb(db);
});

/** Every response is the people-only refusal (hard rule 3). */
function expectHumansOnly(responses: { status: number; body: any }[]) {
  for (const res of responses) {
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("humans_only");
  }
}

describe("agent profiles", () => {
  let po: string;

  it("a person creates a profile and sees it with their connected apps", async () => {
    const res = await server.as(human("ann")).post("/api/v1/agents/profiles", {
      slug: "po",
      display_name: "Product owner",
    });
    expect(res.status).toBe(201);
    expect(res.body.profile).toMatchObject({ slug: "po", kind: "worker" });
    po = res.body.profile.id;

    const list = await server.as(human("ann")).get("/api/v1/agents");
    expect(list.status).toBe(200);
    expect(list.body.profiles.map((p: { slug: string }) => p.slug)).toEqual([
      "po",
    ]);
    expect(list.body.apps).toEqual([
      {
        client_id: APP,
        name: "Claude",
        profile_id: null,
        profile_ids: [],
        hat_id: null,
      },
    ]);
  });

  it("a taken slug is 409 and a bad slug is 400", async () => {
    const taken = await server
      .as(human("ann"))
      .post("/api/v1/agents/profiles", { slug: "po", display_name: "Again" });
    expect(taken.status).toBe(409);
    const bad = await server
      .as(human("ann"))
      .post("/api/v1/agents/profiles", { slug: "PO!", display_name: "Bad" });
    expect(bad.status).toBe(400);
  });

  it("an agent can neither read, create, bind nor delete profiles", async () => {
    const as = server.as(agent("ann"));
    expectHumansOnly([
      await as.get("/api/v1/agents"),
      await as.post("/api/v1/agents/profiles", {
        slug: "boss",
        display_name: "Boss",
      }),
      await as.post("/api/v1/agents/bind", { client_id: APP, profile_id: po }),
      await as.delete(`/api/v1/agents/profiles/${po}`),
    ]);
  });

  it("another person sees none of them and cannot bind or delete them", async () => {
    const list = await server.as(human("bob")).get("/api/v1/agents");
    expect(list.body.profiles).toEqual([]);
    expect(
      list.body.apps.map((a: { client_id: string }) => a.client_id),
    ).toEqual([OTHER_APP]);
    const bind = await server
      .as(human("bob"))
      .post("/api/v1/agents/bind", { client_id: OTHER_APP, profile_id: po });
    expect(bind.status).toBe(404);
    const del = await server
      .as(human("bob"))
      .delete(`/api/v1/agents/profiles/${po}`);
    expect(del.status).toBe(404);
  });

  it("a person binds only an app they connected", async () => {
    const other = await server
      .as(human("ann"))
      .post("/api/v1/agents/bind", { client_id: OTHER_APP, profile_id: po });
    expect(other.status).toBe(404);

    const ok = await server
      .as(human("ann"))
      .post("/api/v1/agents/bind", { client_id: APP, profile_id: po });
    expect(ok.status).toBe(200);
    const list = await server.as(human("ann")).get("/api/v1/agents");
    expect(list.body.apps[0].profile_id).toBe(po);

    const unbind = await server
      .as(human("ann"))
      .post("/api/v1/agents/bind", { client_id: APP, profile_id: null });
    expect(unbind.status).toBe(200);
    const after = await server.as(human("ann")).get("/api/v1/agents");
    expect(after.body.apps[0].profile_id).toBeNull();
  });

  it("a person lets one app hold several roles, only their own (D69)", async () => {
    const make = async (slug: string, who = "ann") =>
      (
        await server.as(human(who)).post("/api/v1/agents/profiles", {
          slug,
          display_name: slug,
          kind: "steward",
        })
      ).body.profile.id as string;
    const secretary = await make("secretary");
    const librarian = await make("librarian");
    const ok = await server.as(human("ann")).post("/api/v1/agents/bind", {
      client_id: APP,
      profile_ids: [secretary, librarian],
    });
    expect(ok.status).toBe(200);
    const list = await server.as(human("ann")).get("/api/v1/agents");
    expect(list.body.apps[0].profile_ids.sort()).toEqual(
      [secretary, librarian].sort(),
    );
    // Several roles: no fixed one.
    expect(list.body.apps[0].profile_id).toBeNull();

    // Another person's role is refused, and nothing changes.
    await seedPersonWithApp("cat", APP);
    const theirs = await make("spy", "cat");
    const refused = await server.as(human("ann")).post("/api/v1/agents/bind", {
      client_id: APP,
      profile_ids: [secretary, theirs],
    });
    expect(refused.status).toBe(404);
    const still = await server.as(human("ann")).get("/api/v1/agents");
    expect(still.body.apps[0].profile_ids).toHaveLength(2);

    // An agent cannot set them.
    const byAgent = await server.as(agent("ann")).post("/api/v1/agents/bind", {
      client_id: APP,
      profile_ids: [secretary],
    });
    expect(byAgent.status).toBe(403);

    const none = await server
      .as(human("ann"))
      .post("/api/v1/agents/bind", { client_id: APP, profile_ids: [] });
    expect(none.status).toBe(200);
    for (const id of [secretary, librarian]) {
      await server.as(human("ann")).delete(`/api/v1/agents/profiles/${id}`);
    }
  });

  it("deleting a profile unbinds its apps", async () => {
    await server
      .as(human("ann"))
      .post("/api/v1/agents/bind", { client_id: APP, profile_id: po });
    const del = await server
      .as(human("ann"))
      .delete(`/api/v1/agents/profiles/${po}`);
    expect(del.status).toBe(204);
    const list = await server.as(human("ann")).get("/api/v1/agents");
    expect(list.body.profiles).toEqual([]);
    expect(list.body.apps[0].profile_id).toBeNull();
  });
});

describe("hats (D44)", () => {
  let annWs: string;
  let parent: string;
  beforeAll(async () => {
    annWs = (
      await seedWorkspace(db, {
        name: "ann",
        members: [{ userId: "ann", role: "owner" }],
      })
    ).id;
    await seedWorkspace(db, {
      name: "bob",
      members: [{ userId: "bob", role: "owner" }],
    });
  });

  it("a person makes a hat in their own brain and lists it", async () => {
    const res = await server.as(human("ann")).post("/api/v1/agents/hats", {
      slug: "parent",
      name: "Parent",
      description: "Home, the kids, school.",
    });
    expect(res.status).toBe(201);
    expect(res.body.hat).toMatchObject({ slug: "parent", name: "Parent" });
    parent = res.body.hat.id;
    const list = await server.as(human("ann")).get("/api/v1/agents/hats");
    expect(list.body.hats.map((h: { slug: string }) => h.slug)).toEqual([
      "parent",
    ]);
    const taken = await server
      .as(human("ann"))
      .post("/api/v1/agents/hats", { slug: "parent", name: "Again" });
    expect(taken.status).toBe(409);
    const bad = await server
      .as(human("ann"))
      .post("/api/v1/agents/hats", { slug: "Not OK", name: "Bad" });
    expect(bad.status).toBe(400);
  });

  it("an agent can neither list, make, bind nor delete hats", async () => {
    const as = server.as(agent("ann"));
    expectHumansOnly([
      await as.get("/api/v1/agents/hats"),
      await as.post("/api/v1/agents/hats", { slug: "boss", name: "Boss" }),
      await as.post("/api/v1/agents/hats/bind", {
        client_id: APP,
        hat_id: parent,
      }),
      await as.delete(`/api/v1/agents/hats/${parent}`),
    ]);
  });

  it("another person sees none of them and cannot bind or delete them", async () => {
    const list = await server.as(human("bob")).get("/api/v1/agents/hats");
    expect(list.body.hats).toEqual([]);
    const bind = await server
      .as(human("bob"))
      .post("/api/v1/agents/hats/bind", {
        client_id: OTHER_APP,
        hat_id: parent,
      });
    expect(bind.status).toBe(404);
    const del = await server
      .as(human("bob"))
      .delete(`/api/v1/agents/hats/${parent}`);
    expect(del.status).toBe(404);
  });

  it("a person binds only an app they connected, and sees it on the app", async () => {
    const other = await server
      .as(human("ann"))
      .post("/api/v1/agents/hats/bind", {
        client_id: OTHER_APP,
        hat_id: parent,
      });
    expect(other.status).toBe(404);
    const ok = await server
      .as(human("ann"))
      .post("/api/v1/agents/hats/bind", { client_id: APP, hat_id: parent });
    expect(ok.status).toBe(200);
    const list = await server.as(human("ann")).get("/api/v1/agents");
    expect(list.body.apps[0]).toMatchObject({ client_id: APP, hat_id: parent });
  });

  it("a hat in use by a memory is kept; once free, deleting it unbinds its apps", async () => {
    const notebook = and(
      eq(memories.workspaceId, annWs),
      eq(memories.layer, "long"),
    );
    await db.update(memories).set({ hatId: parent }).where(notebook);
    const busy = await server
      .as(human("ann"))
      .delete(`/api/v1/agents/hats/${parent}`);
    expect(busy.status).toBe(409);
    expect(busy.body.error.code).toBe("hat_in_use");

    await db.update(memories).set({ hatId: null }).where(notebook);
    const del = await server
      .as(human("ann"))
      .delete(`/api/v1/agents/hats/${parent}`);
    expect(del.status).toBe(204);
    const list = await server.as(human("ann")).get("/api/v1/agents");
    expect(list.body.apps[0].hat_id).toBeNull();
  });
});
