// Package test for agent profiles and identities (hats), without the app (docs/PACKAGES.md): a
// profile belongs to one person and a hat to one brain, so another person or brain can neither
// see nor delete them (hard rule 4), and a hat that still owns a memory is kept.
import type { Db } from "@sky-brain/db/client";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { memories } from "@sky-brain/db/schema";
import { seedWorkspace } from "@sky-brain/memory/test-seeds";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHat, deleteHat, listHats } from "./hats.ts";
import { createProfile, deleteProfile, listProfiles } from "./profiles.ts";

let db: Db;
let anaWs: string;
let zedWs: string;

beforeAll(async () => {
  db = await createTestDb();
  anaWs = (
    await seedWorkspace(db, {
      name: "Ana's brain",
      members: [{ userId: "ana", role: "owner" }],
    })
  ).id;
  zedWs = (
    await seedWorkspace(db, {
      name: "Zed's brain",
      members: [{ userId: "zed", role: "owner" }],
    })
  ).id;
}, 60_000);

afterAll(async () => {
  if (db) await closeTestDb(db);
}, 60_000);

describe("agent profiles", () => {
  it("belong to one person: another cannot list or delete them", async () => {
    const po = await createProfile(db, "ana", {
      slug: "po",
      display_name: "PO",
      kind: "worker",
    });
    expect(po).toMatchObject({ slug: "po", display_name: "PO" });
    expect(
      await createProfile(db, "ana", {
        slug: "po",
        display_name: "Again",
        kind: "worker",
      }),
    ).toBeUndefined();

    expect((await listProfiles(db, "ana")).map((p) => p.slug)).toEqual(["po"]);
    expect(await listProfiles(db, "zed")).toEqual([]);
    expect(await deleteProfile(db, "zed", po!.id)).toBe(false);
    expect(await deleteProfile(db, "ana", po!.id)).toBe(true);
    expect(await listProfiles(db, "ana")).toEqual([]);
  });
});

describe("identities (hats)", () => {
  it("belong to one brain: another brain cannot list or delete them", async () => {
    const work = await createHat(db, anaWs, {
      slug: "work",
      name: "Work",
      description: "",
    });
    expect(work).toMatchObject({ slug: "work", name: "Work" });
    expect(await listHats(db, zedWs)).toEqual([]);
    expect(await deleteHat(db, zedWs, work!.id)).toBe("not_found");
    expect((await listHats(db, anaWs)).map((h) => h.slug)).toEqual(["work"]);
    expect(await deleteHat(db, anaWs, work!.id)).toBe("deleted");
  });

  it("keeps a hat that still owns a memory", async () => {
    const family = await createHat(db, anaWs, {
      slug: "family",
      name: "Family",
      description: "",
    });
    const [inbox] = await db
      .select({ id: memories.id })
      .from(memories)
      .where(and(eq(memories.workspaceId, anaWs), eq(memories.layer, "short")))
      .limit(1);
    await db
      .update(memories)
      .set({ hatId: family!.id })
      .where(eq(memories.id, inbox!.id));
    expect(await deleteHat(db, anaWs, family!.id)).toBe("in_use");
    await db
      .update(memories)
      .set({ hatId: null })
      .where(eq(memories.id, inbox!.id));
    expect(await deleteHat(db, anaWs, family!.id)).toBe("deleted");
  });
});
