// The claim race and the file-overlap lock on a real Postgres (ticket 08). PGlite runs one
// transaction at a time, so `pnpm test` cannot interleave claims; this file runs only with
// `pnpm test:pg` against TEST_DATABASE_URL. Each case seeds its own workspace, so the file can
// run again on the same database.
import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, createPostgresDb, type Db } from "@sky-brain/db/client";
import { hats, invites, members, tasks, user } from "@sky-brain/db/schema";
import { expectOneClaim, world } from "../run-tokens/tests/fixture.ts";
import {
  seedWorkspace,
  startTestServer,
  type TestServer,
} from "../testing/harness.ts";
import { acceptReceivedInvite } from "@sky-brain/board/workspaces/invites-use-cases";
import { seedGoal, seedTask } from "../testing/task-seeds.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  throw new Error(
    "TEST_DATABASE_URL is not set: claim-race.pg.test.ts needs a real Postgres " +
      "(for example postgres://postgres:postgres@localhost:5432/postgres).",
  );
}

let db: Db;
let server: TestServer;
let acceptingDb: Db;
let cancellingDb: Db;
let cancellationServer: TestServer;

beforeAll(async () => {
  db = createPostgresDb(url);
  server = await startTestServer({ db });
  acceptingDb = createPostgresDb(url, { max: 1 });
  cancellingDb = createPostgresDb(url, { max: 1 });
  cancellationServer = await startTestServer({ db: cancellingDb });
});

afterAll(async () => {
  await Promise.all([server?.close(), cancellationServer?.close()]);
  await Promise.all(
    [db, acceptingDb, cancellingDb].filter(Boolean).map(closeDb),
  );
});

const agent = (person: string, id: string) =>
  server.as({ kind: "agent", agent_id: id, on_behalf_of: person });

/** A fresh workspace with an approved goal in its project A. */
async function approvedGoal() {
  const w = await world(db);
  const g = await seedGoal(db, {
    workspaceId: w.workspaceId,
    projectId: w.projectA,
    status: "approved",
    approvedBy: w.editor,
  });
  return { w, goalId: g.id };
}

async function statuses(ids: string[]) {
  const rows = await db
    .select({ status: tasks.status, claimSeq: tasks.claimSeq })
    .from(tasks)
    .where(inArray(tasks.id, ids));
  return rows;
}

describe("claims on a real Postgres", () => {
  it("twenty concurrent claims of one ready task from twenty agents: exactly one 200", async () => {
    const { w, goalId } = await approvedGoal();
    const t = await seedTask(db, { goalId });
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        agent(w.editor, `racer-${i}`).post(`/api/v1/tasks/${t.id}/claim`, {}),
      ),
    );
    expectOneClaim(results, 19, "already_claimed");
    expect(await statuses([t.id])).toEqual([
      { status: "in_progress", claimSeq: 1 },
    ]);
  });

  it("ten tasks whose files all overlap, claimed concurrently: exactly one in_progress", async () => {
    const { w, goalId } = await approvedGoal();
    const ids: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      // Every pair overlaps: each list names the folder `src/shared`.
      const files = ["src/shared", `src/shared/f${i}.ts`];
      ids.push((await seedTask(db, { goalId, files })).id);
    }
    const results = await Promise.all(
      ids.map((id, i) =>
        agent(w.editor, `overlap-${i}`).post(`/api/v1/tasks/${id}/claim`, {}),
      ),
    );
    expectOneClaim(results, 9, "files_busy");
    const rows = await statuses(ids);
    expect(rows.filter((r) => r.status === "in_progress")).toHaveLength(1);
    expect(rows.filter((r) => r.status === "pending")).toHaveLength(9);
  });

  it("ten tasks with disjoint files, claimed concurrently: all ten get 200", async () => {
    const { w, goalId } = await approvedGoal();
    const ids: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      ids.push((await seedTask(db, { goalId, files: [`lane-${i}/a.ts`] })).id);
    }
    const results = await Promise.all(
      ids.map((id, i) =>
        agent(w.editor, `disjoint-${i}`).post(`/api/v1/tasks/${id}/claim`, {}),
      ),
    );
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(200));
    const rows = await statuses(ids);
    expect(rows.every((r) => r.status === "in_progress")).toBe(true);
  });
});

async function backendPid(connection: Db): Promise<number> {
  const [row] = await connection
    .select({ pid: sql<number>`pg_backend_pid()` })
    .from(sql`(select 1) as connection`);
  return row!.pid;
}

async function waitForRowLock(pid: number) {
  await expect
    .poll(
      async () => {
        const rows = await db
          .select({ pid: sql<number>`pid` })
          .from(sql`pg_stat_activity`)
          .where(sql`pid = ${pid} and wait_event_type = 'Lock'`);
        return rows.length;
      },
      { timeout: 10_000 },
    )
    .toBe(1);
}

it.each(["accept", "cancel"] as const)(
  "%s wins the pending invitation on separate connections",
  async (first) => {
    const owner = randomUUID();
    const who = { userId: randomUUID(), email: `${randomUUID()}@example.test` };
    await db
      .insert(user)
      .values({
        id: who.userId,
        name: "Recipient",
        email: who.email,
        emailVerified: true,
      });
    const { id: workspaceId } = await seedWorkspace(db, {
      name: "Shared invitations",
      members: [{ userId: owner, role: "owner" }],
    });
    const [identity] = await db
      .insert(hats)
      .values({
        workspaceId,
        name: "Team",
        slug: "team",
      })
      .returning({ id: hats.id });
    const [invite] = await db
      .insert(invites)
      .values({
        workspaceId,
        email: who.email,
        invitedBy: owner,
        role: "editor",
      })
      .returning();
    const accept = () =>
      acceptReceivedInvite(
        acceptingDb,
        { actor: { kind: "human", user_id: who.userId } },
        invite!.id,
        new Date(),
      );
    const cancel = () =>
      cancellationServer
        .as({ kind: "human", user_id: owner })
        .post(`/api/v1/invites/${invite!.id}/revoke`, {});
    const acceptPid = await backendPid(acceptingDb);
    const cancelPid = await backendPid(cancellingDb);
    let acceptance: ReturnType<typeof accept> | undefined;
    let cancellation: ReturnType<typeof cancel> | undefined;
    const start = {
      accept: () => {
        acceptance = accept();
        void acceptance.catch(() => {});
      },
      cancel: () => {
        cancellation = cancel();
      },
    };
    const pids = { accept: acceptPid, cancel: cancelPid };

    try {
      await db.transaction(async (tx) => {
        await tx
          .update(invites)
          .set({ role: "viewer", identityIds: [identity!.id] })
          .where(eq(invites.id, invite!.id));
        start[first]();
        await waitForRowLock(pids[first]);
        const second = first === "accept" ? "cancel" : "accept";
        start[second]();
        await waitForRowLock(pids[second]);
      });
    } finally {
      await Promise.allSettled([acceptance, cancellation]);
    }

    if (first === "accept") {
      await expect(acceptance).resolves.toEqual({ workspace_id: workspaceId });
    } else {
      await expect(acceptance).rejects.toMatchObject({ status: 409 });
    }
    const result = await cancellation!;
    expect(result.status).toBe(200);
    expect(result.body.state).toBe(
      first === "accept" ? "accepted" : "cancelled",
    );
    if (first === "accept") {
      await expect(accept()).resolves.toEqual({ workspace_id: workspaceId });
    } else {
      await expect(accept()).rejects.toMatchObject({ status: 409 });
    }
    const granted = await db
      .select({ role: members.role, identityIds: members.identityIds })
      .from(members)
      .where(
        and(
          eq(members.workspaceId, workspaceId),
          eq(members.userId, who.userId),
        ),
      );
    expect(granted).toEqual(
      first === "accept"
        ? [{ role: "viewer", identityIds: [identity!.id] }]
        : [],
    );
  },
);
