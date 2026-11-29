// The Keeper tests' world (D60, D64): Alice's and Bob's brains, a "work" project in Alice's, and
// a test server on the test's own clock.
import { eq } from "drizzle-orm";
import { workspaces } from "@sky-brain/db/schema";
import * as h from "./harness.ts";
import { seedTwoBrains } from "./two-brains.ts";

export interface KeeperWorld {
  db: h.Db;
  server: h.TestServer;
  wsA: string;
  wsB: string;
  workProject: string;
}

export async function keeperWorld(now: () => Date): Promise<KeeperWorld> {
  const db = await h.createTestDb();
  const wsA = await seedTwoBrains(db);
  const [b] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.name, "b"));
  const workProject = (
    await h.seedProject(db, { workspaceId: wsA, slug: "work", name: "Work" })
  ).id;
  const server = await h.startTestServer({ db, now });
  return { db, server, wsA, wsB: b!.id, workProject };
}

export const closeKeeperWorld = (w: KeeperWorld | undefined) =>
  w?.server.close().then(() => h.closeTestDb(w.db));
