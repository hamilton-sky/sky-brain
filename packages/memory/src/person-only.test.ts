// Package test: memory's person-only use cases ask the policy themselves (hard rule 3).
import {
  AT,
  asAgent,
  NO_SUCH_ID,
  outcomeOf,
  personOnlyCases,
} from "@sky-brain/kernel/policy/policy-testing";
import type { Db } from "@sky-brain/db/client";
import { expect, it } from "vitest";
import { entryUseCases } from "./entry-use-cases.ts";

const uc = (db: Db) => entryUseCases({ db });

personOnlyCases("memory person-only use cases", [
  ["approve an entry", (db, ctx) => uc(db).decide(ctx, NO_SUCH_ID, "approved")],
  ["reject an entry", (db, ctx) => uc(db).decide(ctx, NO_SUCH_ID, "rejected")],
  [
    "revise an entry",
    (db, ctx) => uc(db).revise(ctx, NO_SUCH_ID, { body: "new" }, AT),
  ],
  [
    "resolve a comment",
    (db, ctx) => uc(db).resolveComment(ctx, NO_SUCH_ID, NO_SUCH_ID, true, AT),
  ],
  [
    "delete a comment",
    (db, ctx) => uc(db).deleteComment(ctx, NO_SUCH_ID, NO_SUCH_ID),
  ],
]);

it("an agent cannot create a memory", async () => {
  // Refused before the database is read, so no database is needed.
  const db = undefined as unknown as Db;
  expect(
    await outcomeOf(
      uc(db).createMemory(asAgent, { layer: "long", name: "x" }, AT),
    ),
  ).toBe("403 humans_only");
});
