// The event bus alone, on a migrated PGlite: subscribers run in savepoints, so a failing one
// neither refuses the write nor stops the others, and follow-up events are emitted in turn.
import type { Actor } from "@sky-brain/shared/actor";
import { sql } from "drizzle-orm";
import type { Db } from "@sky-brain/db/client";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DomainEvents, type DomainEvent } from "./domain-events.ts";

const actor: Actor = { kind: "human", user_id: "ana" };
const T = new Date("2026-12-01T10:00:00Z");
const captured: DomainEvent = {
  type: "entry_captured",
  actor,
  entry: { workspaceId: "ws", layer: "short" },
};

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await db.execute(sql`create table seen (what text not null)`);
}, 60_000);
afterAll(() => closeTestDb(db));

async function seen(): Promise<string[]> {
  const res = (await db.execute(sql`select what from seen order by what`)) as {
    rows: { what: string }[];
  };
  return res.rows.map((r) => r.what);
}

describe("domain events", () => {
  it("a failing subscriber is rolled back alone; the write and the others stand", async () => {
    const events = new DomainEvents()
      .on("entry_captured", async (tx) => {
        await tx.execute(sql`insert into seen values ('half-done')`);
        throw new Error("boom");
      })
      .on("entry_captured", async (tx) => {
        await tx.execute(sql`insert into seen values ('other')`);
      });
    await db.transaction(async (tx) => {
      await tx.execute(sql`insert into seen values ('write')`);
      await events.emit(tx, captured, T);
    });
    expect(await seen()).toEqual(["other", "write"]);
  });

  it("emits a subscriber's follow-up events, and nothing without subscribers", async () => {
    await db.execute(sql`delete from seen`);
    const events = new DomainEvents()
      .on("entry_captured", () =>
        Promise.resolve([
          { type: "keeper_asked" as const, workspaceId: "ws", userId: "ana" },
        ]),
      )
      .on("keeper_asked", async (tx, e) => {
        await tx.execute(sql`insert into seen values (${e.userId})`);
      });
    await db.transaction((tx) => events.emit(tx, captured, T));
    await db.transaction((tx) => new DomainEvents().emit(tx, captured, T));
    expect(await seen()).toEqual(["ana"]);
  });
});
