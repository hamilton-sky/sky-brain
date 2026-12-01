// For package tests of person-only use cases (tests only). `personOnlyCases` checks each call
// twice against a migrated PGlite: an agent gets 403 `humans_only` (the use case asks the policy
// itself, so an MCP tool calling it directly is refused too), and a person passes the policy and
// reaches the lookup, 404 for an id no row has.
import type { Db } from "@sky-brain/db/client";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CallContext } from "../actor/call-context.ts";
import { HttpError } from "../http/http-error.ts";

export const NO_SUCH_ID = "11111111-2222-4333-8444-555555555555";
export const AT = new Date("2026-12-01T10:00:00Z");
export const asPerson: CallContext = {
  actor: { kind: "human", user_id: "ana" },
};
export const asAgent: CallContext = {
  actor: { kind: "agent", agent_id: "mcp/test", on_behalf_of: "ana" },
};

/** "403 humans_only", "404 not_found", ... or "ok". */
export async function outcomeOf(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (err) {
    if (err instanceof HttpError) return `${err.status} ${err.code}`;
    throw err;
  }
  return "ok";
}

export type PersonOnlyCall = [
  name: string,
  call: (db: Db, ctx: CallContext) => Promise<unknown>,
];

/** Registers the refused and allowed test of each call on a fresh test database. */
export function personOnlyCases(title: string, calls: PersonOnlyCall[]): void {
  describe(title, () => {
    let db: Db;
    beforeAll(async () => {
      db = await createTestDb();
    }, 60_000);
    afterAll(() => closeTestDb(db));

    it.each(calls)("an agent cannot %s: 403 humans_only", async (_n, call) => {
      expect(await outcomeOf(call(db, asAgent))).toBe("403 humans_only");
    });

    it.each(calls)(
      "a person may %s: past the policy to the lookup",
      async (_n, call) => {
        expect(await outcomeOf(call(db, asPerson))).toBe("404 not_found");
      },
    );
  });
}
