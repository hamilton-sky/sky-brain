// A person's language on the account (D78): the person reads it with /me and changes it; an agent
// acting for them cannot change it, and nobody reads or changes another person's choice.
import type { Actor } from "@sky-brain/shared/actor";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { user } from "@sky-brain/db/schema";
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

const person = (id: string): Actor => ({ kind: "human", user_id: id });
const ann = person("ann");
const ben = person("ben");
// An app acting for Ann: it may read and propose, never change Ann's settings.
const annAgent: Actor = {
  kind: "agent",
  agent_id: "mcp/claude.ai/po",
  on_behalf_of: "ann",
};

beforeAll(async () => {
  db = await createTestDb();
  for (const id of ["ann", "ben"]) {
    await db.insert(user).values({ id, name: id, email: `${id}@example.test` });
    await seedWorkspace(db, {
      name: id,
      members: [{ userId: id, role: "owner" }],
    });
  }
  server = await startTestServer({ db });
}, 60_000);

afterAll(async () => {
  await server?.close();
  if (db) await closeTestDb(db);
});

const languageOf = async (actor: Actor) =>
  (await server.as(actor).get("/api/v1/me")).body.settings?.language;

describe("person settings", () => {
  it("a person with no pick yet reads null", async () => {
    expect(await languageOf(ann)).toBeNull();
  });

  it("a person saves their language, and only theirs changes", async () => {
    const saved = await server
      .as(ann)
      .patch("/api/v1/me/settings", { language: "he" });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ settings: { language: "he" } });
    expect(await languageOf(ann)).toBe("he");
    expect(await languageOf(ben)).toBeNull();

    const cleared = await server
      .as(ann)
      .patch("/api/v1/me/settings", { language: null });
    expect(cleared.body).toEqual({ settings: { language: null } });
    // An empty change keeps what is there.
    await server.as(ben).patch("/api/v1/me/settings", { language: "he" });
    expect(
      (await server.as(ben).patch("/api/v1/me/settings", {})).body,
    ).toEqual({ settings: { language: "he" } });
  });

  it("an agent cannot change the language, and does not see it", async () => {
    const refused = await server
      .as(annAgent)
      .patch("/api/v1/me/settings", { language: "en" });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe("humans_only");
    expect(await languageOf(annAgent)).toBeUndefined();
  });

  it("refuses a language it does not offer, another person's id, or no session", async () => {
    const unknown = await server
      .as(ann)
      .patch("/api/v1/me/settings", { language: "xx" });
    expect(unknown.status).toBe(400);
    // The person is the session's, never a field in the body.
    const smuggled = await server
      .as(ann)
      .patch("/api/v1/me/settings", { language: "en", user_id: "ben" });
    expect(smuggled.status).toBe(400);
    expect(await languageOf(ben)).toBe("he");
    const anonymous = await server.anonymous.patch("/api/v1/me/settings", {
      language: "en",
    });
    expect(anonymous.status).toBe(401);
  });
});
