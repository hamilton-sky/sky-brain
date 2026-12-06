import { closeDb, createPostgresDb, migrateDb } from "@sky-brain/db/client";

/** Test files share one disposable database. Apply DDL before Vitest starts its workers. */
export default async function migrateTestPostgres() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url)
    throw new Error("The PostgreSQL test suite needs TEST_DATABASE_URL.");
  const db = createPostgresDb(url);
  try {
    await migrateDb(db);
  } finally {
    await closeDb(db);
  }
}
