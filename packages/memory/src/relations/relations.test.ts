// Package test for decision history (D84) against a migrated PGlite: a person's relation holds at
// once, an agent's waits for a person (hard rule 3); states read current, replaced, contradicted,
// expired and proposed; another brain is 404 (hard rule 4); a viewer cannot relate (403).
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Db } from "@sky-brain/db/client";
import { closeTestDb, createTestDb } from "@sky-brain/db/test-db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedEntry, seedWorkspace } from "../test-seeds.ts";
import { decideRelation, relate } from "./relations.ts";
import { decisionFindings, decisionsView } from "./decisions.ts";

const NOW = new Date();
const human = (user_id: string): CallContext => ({
  actor: { kind: "human", user_id },
});
const ana = human("ana");
const bot: CallContext = {
  actor: { kind: "agent", agent_id: "mcp/claude.ai", on_behalf_of: "ana" },
};

let db: Db;
let ws: string;
const ids: Record<string, string> = {};

beforeAll(async () => {
  db = await createTestDb();
  ws = (
    await seedWorkspace(db, {
      name: "Ana's brain",
      members: [
        { userId: "ana", role: "owner" },
        { userId: "vic", role: "viewer" },
      ],
    })
  ).id;
  await seedWorkspace(db, {
    name: "Zed's",
    members: [{ userId: "zed", role: "owner" }],
  });
  for (const [key, title] of [
    ["render", "Host on Render"],
    ["vercel", "Host everything on Vercel"],
    ["muse", "Muse runs the Keepers"],
    ["claude", "Claude runs the Keepers"],
    ["freeze", "Feature freeze until 14 Dec"],
    ["pg", "Postgres is the source of truth"],
  ] as const) {
    ids[key] = (
      await seedEntry(db, {
        workspaceId: ws,
        layer: "long",
        kind: "decision",
        title,
        body: title,
      })
    ).id;
  }
  ids.draft = (
    await seedEntry(db, {
      workspaceId: ws,
      kind: "decision",
      trust: "proposed",
      title: "Use a graph database",
      body: "b",
      expiresAt: new Date(+NOW + 86_400_000 * 10),
    })
  ).id;
}, 60_000);
afterAll(() => closeTestDb(db));

const stateOf = async (key: string) => {
  const { decisions } = await decisionsView(db, ana, { limit: 50 }, NOW);
  return decisions.find((d) => d.entry_id === ids[key]);
};

describe("decision history", () => {
  it("a person's replaces holds at once and says why", async () => {
    await relate(
      db,
      ana,
      {
        entry_id: ids.vercel!,
        relation: "replaces",
        target_id: ids.render!,
        reason: "One host for UI and server",
      },
      NOW,
    );
    const old = await stateOf("render");
    expect(old?.state).toBe("replaced");
    expect(old?.because[0]).toMatchObject({
      entry_id: ids.vercel,
      reason: "One host for UI and server",
    });
    expect((await stateOf("vercel"))?.state).toBe("current");
  });

  it("an agent's relation waits for a person, who approves it", async () => {
    const { relation } = await relate(
      db,
      bot,
      {
        entry_id: ids.muse!,
        relation: "contradicts",
        target_id: ids.claude!,
      },
      NOW,
    );
    expect(relation.status).toBe("proposed");
    expect((await stateOf("claude"))?.state).toBe("current");
    expect((await stateOf("muse"))?.proposed_relations).toHaveLength(1);
    await expect(
      decideRelation(db, bot, relation.id, "approve", NOW),
    ).rejects.toMatchObject({ status: 403 });
    await decideRelation(db, ana, relation.id, "approve", NOW);
    expect((await stateOf("claude"))?.state).toBe("contradicted");
    expect((await stateOf("muse"))?.state).toBe("contradicted");
    const findings = await decisionFindings(db, ana.actor, ws, NOW);
    expect(findings.map((f) => f.code)).toContain("decisions_contradicted");
    await expect(
      decideRelation(db, ana, relation.id, "reject", NOW),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("a replacement settles a contradiction", async () => {
    await relate(
      db,
      ana,
      { entry_id: ids.muse!, relation: "replaces", target_id: ids.claude! },
      NOW,
    );
    expect((await stateOf("muse"))?.state).toBe("current");
    expect((await stateOf("claude"))?.state).toBe("replaced");
  });

  it("valid_until expires a decision", async () => {
    await relate(
      db,
      ana,
      {
        entry_id: ids.freeze!,
        relation: "valid_until",
        until: new Date(+NOW - 1000).toISOString(),
      },
      NOW,
    );
    expect((await stateOf("freeze"))?.state).toBe("expired");
  });

  it("lists depends_on and marks proposals", async () => {
    await relate(
      db,
      ana,
      { entry_id: ids.vercel!, relation: "depends_on", target_id: ids.pg! },
      NOW,
    );
    expect((await stateOf("vercel"))?.depends_on).toEqual([ids.pg]);
    expect((await stateOf("draft"))?.state).toBe("proposed");
  });

  it("refuses a duplicate (409), a viewer (403) and another brain (404)", async () => {
    await expect(
      relate(
        db,
        ana,
        { entry_id: ids.vercel!, relation: "depends_on", target_id: ids.pg! },
        NOW,
      ),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      relate(
        db,
        human("vic"),
        { entry_id: ids.pg!, relation: "confirmed_by", target_id: ids.vercel! },
        NOW,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      relate(
        db,
        human("zed"),
        { entry_id: ids.pg!, relation: "confirmed_by", target_id: ids.vercel! },
        NOW,
      ),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      decisionsView(db, human("zed"), { workspace_id: ws, limit: 5 }, NOW),
    ).rejects.toMatchObject({ status: 404 });
  });
});
