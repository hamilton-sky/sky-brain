// Vitest helpers for database tests in any package. Tests only.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect } from "vitest";
import type { Db } from "./client.ts";
import { closeTestDb, createTestDb } from "./test-db.ts";

/** A fresh migrated PGlite for this file; read `db()` inside tests only. */
export function useTestDb(): () => Db {
  let db: Db | undefined;
  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);
  afterAll(async () => {
    if (db) await closeTestDb(db);
  }, 60_000);
  return () => db!;
}

/** An append-only table refuses TRUNCATE and keeps every row. */
export async function expectTruncateRefused(
  db: Db,
  table: "audit_log" | "task_events",
  rows: () => Promise<unknown[]>,
): Promise<void> {
  const before = await rows();
  await expect(
    db.execute(sql.raw(`truncate table ${table}`)),
  ).rejects.toMatchObject({
    cause: {
      message: expect.stringMatching(/append-only: TRUNCATE/) as unknown,
    },
  });
  expect(await rows()).toEqual(before);
  expect(before.length).toBeGreaterThan(0);
}
