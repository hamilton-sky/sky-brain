// Package test: the board's person-only use cases ask the policy themselves (hard rule 3).
import {
  AT,
  asAgent,
  NO_SUCH_ID,
  outcomeOf,
  personOnlyCases,
} from "@sky-brain/kernel/policy/policy-testing";
import type { Db } from "@sky-brain/db/client";
import { expect, it } from "vitest";
import {
  approveJob,
  changeTimeZone,
  skipJob,
} from "./keepers/keepers-use-cases.ts";
import { changeGoal, detachGoalDocument } from "./tasks/goal-use-cases.ts";
import { releaseTaskText } from "./tasks/task-text-release.ts";

const unreached = () => Promise.reject(new Error("unreached"));

personOnlyCases("board person-only use cases", [
  [
    "approve a goal",
    (db, ctx) => changeGoal(db, ctx, NO_SUCH_ID, AT, "approve", unreached),
  ],
  [
    "archive a goal",
    (db, ctx) => changeGoal(db, ctx, NO_SUCH_ID, AT, "change_goal", unreached),
  ],
  [
    "remove a goal document",
    (db, ctx) => detachGoalDocument(db, ctx, NO_SUCH_ID, NO_SUCH_ID),
  ],
  [
    "release held task text",
    (db, ctx) => releaseTaskText(db, ctx, NO_SUCH_ID, AT),
  ],
  [
    "approve a Keeper job",
    (db, ctx) => approveJob(db, ctx, NO_SUCH_ID, () => AT),
  ],
  ["skip a Keeper job", (db, ctx) => skipJob(db, ctx, NO_SUCH_ID, () => AT)],
]);

it("an agent cannot change the time zone", async () => {
  // Refused before the database is read, so no database is needed.
  const db = undefined as unknown as Db;
  expect(
    await outcomeOf(
      changeTimeZone(db, asAgent, undefined, "Asia/Jerusalem", () => AT),
    ),
  ).toBe("403 humans_only");
});
