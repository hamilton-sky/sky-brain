import { randomUUID } from "node:crypto";
import { createPostgresDb, closeDb } from "@sky-brain/db/client";
import { entries, approvalRequests } from "@sky-brain/db/schema";
import { createApproval } from "@sky-brain/approvals/approvals/approvals-service";
import { decideApproval } from "@sky-brain/approvals/approvals/approvals-decide";
import { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import { assertCanWrite } from "@sky-brain/kernel/policy/policy";
import { reviseEntry, reviseInTx } from "@sky-brain/memory/revise";
import { defaultMemory } from "@sky-brain/memory/memories";
import { seedEntry, seedWorkspace } from "@sky-brain/memory/test-seeds";
import { eq } from "drizzle-orm";
import pg from "pg";
import { afterAll, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is required.");
const observer = new pg.Pool({ connectionString: url });
const reviewerName = `reviewer-${randomUUID()}`;
const writerName = `writer-${randomUUID()}`;
function connection(name: string) {
  const target = new URL(url!);
  target.searchParams.set("application_name", name);
  return createPostgresDb(target.href);
}
const reviewer = connection(reviewerName);
const writer = connection(writerName);

afterAll(async () => {
  await Promise.all([closeDb(reviewer), closeDb(writer), observer.end()]);
});

async function waitForRowLock(name: string) {
  await expect
    .poll(
      async () => {
        const { rows } = await observer.query(
          "SELECT wait_event_type FROM pg_stat_activity WHERE application_name = $1 AND state = 'active'",
          [name],
        );
        return rows[0]?.wait_event_type;
      },
      { timeout: 5_000 },
    )
    .toBe("Lock");
}

async function fixture() {
  const owner = { kind: "human", user_id: randomUUID() } as const;
  const { id: workspaceId } = await seedWorkspace(reviewer, {
    name: "Review queue",
    members: [{ userId: owner.user_id, role: "owner" }],
  });
  const shared = { workspaceId, kind: "decision" } as const;
  const base = await seedEntry(reviewer, {
    ...shared,
    title: "CSV",
    body: "Keep CSV.",
  });
  const proposed = await seedEntry(reviewer, {
    ...shared,
    trust: "proposed",
    title: "TSV",
    body: "Use TSV.",
  });
  const destination = await defaultMemory(reviewer, workspaceId, "long");
  const now = new Date();
  const approval = await createApproval(
    reviewer,
    { actor: owner },
    {
      reason: "Review export format",
      items: [
        {
          kind: "entry",
          id: proposed.id,
          revises: base.id,
          contradicts: base.id,
        },
      ],
    },
    assertCanWrite,
    now,
  );
  const approve = (events?: DomainEvents) =>
    decideApproval(
      reviewer,
      owner,
      approval.id,
      "approved",
      {
        items: [
          { id: proposed.id, action: "approve", save_to: destination.id },
        ],
      },
      assertCanWrite,
      now,
      events,
    );
  return { owner, base, proposed, approval, now, approve };
}

it("waits for an earlier comparison revision and refuses its stale pin", async () => {
  const { owner, base, proposed, approval, now, approve } = await fixture();
  const revised = Promise.withResolvers<void>();
  const commit = Promise.withResolvers<void>();
  const update = writer.transaction(async (tx) => {
    await reviseInTx(tx, owner, base.id, { body: "Keep CSV with UTF-8." }, now);
    revised.resolve();
    await commit.promise;
  });
  await Promise.race([revised.promise, update]);
  const decision = approve().catch((error: unknown) => error);
  try {
    await waitForRowLock(reviewerName);
  } finally {
    commit.resolve();
    await Promise.all([update, decision]);
  }
  expect(await decision).toMatchObject({ status: 409, code: "superseded" });
  const [row] = await reviewer
    .select()
    .from(approvalRequests)
    .where(eq(approvalRequests.id, approval.id));
  const [item] = await reviewer
    .select()
    .from(entries)
    .where(eq(entries.id, proposed.id));
  expect(row?.status).toBe("superseded");
  expect(item?.trust).toBe("proposed");
});

it("holds the comparison pin until a decision that arrived first commits", async () => {
  const { owner, base, now, approve } = await fixture();
  const checked = Promise.withResolvers<void>();
  const commit = Promise.withResolvers<void>();
  const events = new DomainEvents().on("entries_kept", async () => {
    checked.resolve();
    await commit.promise;
  });
  const decision = approve(events);
  await Promise.race([checked.promise, decision]);
  const update = reviseEntry(
    writer,
    owner,
    base.id,
    { body: "Keep CSV with UTF-8." },
    now,
  );
  try {
    await waitForRowLock(writerName);
  } finally {
    commit.resolve();
    await Promise.all([decision, update]);
  }
  expect((await decision).status).toBe("approved");
  expect((await update).version).toBe(2);
});
