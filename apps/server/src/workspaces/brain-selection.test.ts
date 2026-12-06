import { afterAll, beforeAll, expect, it } from "vitest";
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
let personal: string;
let shared: string;
beforeAll(async () => {
  db = await createTestDb();
  personal = (
    await seedWorkspace(db, {
      name: "Personal",
      members: [{ userId: "member", role: "owner" }],
    })
  ).id;
  shared = (
    await seedWorkspace(db, {
      name: "Shared",
      members: [{ userId: "member", role: "editor" }],
    })
  ).id;
  server = await startTestServer({ db });
});
afterAll(async () => {
  await server?.close();
  if (db) await closeTestDb(db);
});

it("keeps simultaneous browser selections independent for capture, reads and projects", async () => {
  const client = server.as({ kind: "human", user_id: "member" });
  const request = (workspace: string, path: string, body?: unknown) =>
    client.request("/api/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "x-sky-brain-workspace": workspace,
        "content-type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const [mine, theirs] = await Promise.all(
    [personal, shared].map((workspace) =>
      request(workspace, "entries", {
        kind: "fact",
        title: "A note",
        body: "Chosen brain",
      }),
    ),
  );
  expect(mine!.status).toBe(201);
  expect(theirs!.status).toBe(201);
  expect(mine!.body.entry.workspace_id).toBe(personal);
  expect(theirs!.body.entry.workspace_id).toBe(shared);
  expect(
    (await request(personal, "entries/" + theirs!.body.entry.id)).status,
  ).toBe(404);
  expect(
    (
      await request(shared, "projects", {
        workspace_id: shared,
        name: "Shared plan",
      })
    ).status,
  ).toBe(201);
  expect((await request(personal, "projects")).body.projects).toHaveLength(0);
  expect((await request(shared, "projects")).body.projects).toHaveLength(1);
  expect(
    (
      await request(shared, "projects", {
        workspace_id: personal,
        name: "Wrong target",
      })
    ).status,
  ).toBe(404);
});
