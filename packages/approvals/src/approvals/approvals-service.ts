import { membershipFor } from "@sky-brain/kernel/scope/selected-workspace";
// Approval requests (docs/vision/HATS-AND-APPROVAL.md Part 2, D31): an agent asks the person to
// approve exact goals or entries; the person decides on sky-brain's own page, in their own
// session. Every item is pinned to the state it was in when asked, so what the person saw is
// what gets approved: a changed item makes the whole request `superseded`.
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { Actor } from "@sky-brain/shared/actor";
import {
  APPROVAL_CAPS,
  type ApprovalCreateRequest,
} from "@sky-brain/shared/approvals";
import type { Role } from "@sky-brain/shared/enums";
import { and, count, desc, eq, gt, max, type SQL } from "drizzle-orm";
import { auditActor, authorOf, personOf } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import {
  approvalRequests,
  entries,
  goals,
  members,
  tasks,
  type PinnedItem,
} from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { findEntry } from "@sky-brain/memory/entries-service";
import { memberRole } from "@sky-brain/kernel/scope/member-role";
import { findGoal } from "@sky-brain/board/tasks/goals-service";
import { assertDoneGoal } from "@sky-brain/board/tasks/goal-archive";
import {
  findMemory,
  workspaceIdentityIds,
  type MemoryRow,
} from "@sky-brain/memory/memories";

import { approvalVisibility, requesterDetails } from "./approval-visibility.ts";
import { pinApprovedDecision } from "./review-evidence.ts";

export type ApprovalRow = typeof approvalRequests.$inferSelect;

export const notFound = () =>
  new HttpError(404, "not_found", "No such approval request.");

/** The state a goal is in, as one string: its status, its last change, and its tasks'. */
async function goalPin(db: DbOrTx, goalId: string): Promise<string | null> {
  const [goal] = await db
    .select({ status: goals.status, updatedAt: goals.updatedAt })
    .from(goals)
    .where(eq(goals.id, goalId));
  if (!goal) return null;
  const [t] = await db
    .select({ n: count(), last: max(tasks.updatedAt) })
    .from(tasks)
    .where(eq(tasks.goalId, goalId));
  return `${goal.status}|${goal.updatedAt.getTime()}|${t?.n ?? 0}|${t?.last?.getTime() ?? 0}`;
}

async function entryPin(db: DbOrTx, entryId: string): Promise<string | null> {
  const [entry] = await db
    .select({ version: entries.version, trust: entries.trust })
    .from(entries)
    .where(eq(entries.id, entryId));
  return entry ? `${entry.trust}|v${entry.version}` : null;
}

export const pinOf = (db: DbOrTx, item: { kind: string; id: string }) =>
  item.kind === "goal" ? goalPin(db, item.id) : entryPin(db, item.id);

/** A memory an entry can be kept in: in the same brain, one the caller may read. Else 400. */
export async function assertTarget(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  memoryId: string,
): Promise<MemoryRow> {
  let memory: MemoryRow | undefined;
  try {
    ({ memory } = await findMemory(db, actor, memoryId));
  } catch {
    memory = undefined;
  }
  if (
    !memory ||
    memory.workspaceId !== workspaceId ||
    memory.layer === "working"
  ) {
    throw new HttpError(
      400,
      "invalid_request",
      "No such memory in this brain to keep it in.",
      { field: "save_to" },
    );
  }
  const allowed = await workspaceIdentityIds(db, actor, workspaceId);
  if (
    allowed !== null &&
    (memory.hatId === null || !allowed.includes(memory.hatId))
  ) {
    throw new HttpError(
      400,
      "invalid_request",
      "You can only file entries in a memory for an identity you were invited to.",
      { field: "save_to" },
    );
  }
  return memory;
}

/**
 * Checks each item exists, the caller may see it, it is waiting for a person (a draft goal, a
 * proposed entry) and all are in one workspace. Returns that workspace and the caller's role.
 */
async function resolveItems(
  db: Db,
  actor: Actor,
  body: ApprovalCreateRequest,
  now: Date,
): Promise<{ workspaceId: string; role: Role; pinned: PinnedItem[] }> {
  const found: { workspaceId: string; role: Role; item: PinnedItem }[] = [];
  for (const ref of body.items) {
    if (ref.kind === "goal") {
      const { goal, role } = await findGoal(db, actor, ref.id);
      if (ref.archive) {
        // D73: a done goal, still on the Board, may be asked about only to archive it.
        if (goal.archivedAt !== null) {
          throw new HttpError(
            409,
            "invalid_state",
            "The goal is already archived.",
            {
              field: `item:${ref.id}`,
            },
          );
        }
        await assertDoneGoal(db, actor, goal, now, "archived");
        found.push({
          workspaceId: goal.workspaceId,
          role,
          item: {
            kind: "goal",
            id: ref.id,
            archive: true,
            pin: (await goalPin(db, ref.id))!,
          },
        });
        continue;
      }
      if (goal.status !== "draft") {
        throw new HttpError(
          409,
          "invalid_state",
          "Only a draft goal waits for approval.",
          {
            field: `item:${ref.id}`,
          },
        );
      }
      found.push({
        workspaceId: goal.workspaceId,
        role,
        item: { kind: "goal", id: ref.id, pin: (await goalPin(db, ref.id))! },
      });
    } else {
      const { entry, role } = await findEntry(db, actor, ref.id);
      // An approved entry may be asked about only to re-type it (D54, D57) or to file it in
      // another memory (D70): the person's yes keeps their own copy there.
      const retype =
        entry.trust === "approved" &&
        ref.memory_type !== undefined &&
        ref.save_to === undefined;
      const file =
        entry.trust === "approved" &&
        ref.save_to !== undefined &&
        ref.save_to !== entry.memoryId;
      if (entry.trust !== "proposed" && !retype && !file) {
        throw new HttpError(
          409,
          "invalid_state",
          "Only a proposed entry waits for approval; an approved one only for a new memory_type or another memory (save_to).",
          {
            field: `item:${ref.id}`,
          },
        );
      }
      if (ref.save_to !== undefined) {
        await assertTarget(db, actor, entry.workspaceId, ref.save_to);
      }
      const { save_to, memory_type, revises, contradicts, ...rest } = ref;
      if (
        (revises || contradicts) &&
        (entry.trust !== "proposed" || entry.kind !== "decision")
      ) {
        throw new HttpError(
          400,
          "invalid_request",
          "Only a proposed decision can revise or contradict an approved decision.",
        );
      }
      const revision = revises
        ? await pinApprovedDecision(
            db,
            actor,
            entry.workspaceId,
            entry.id,
            revises,
          )
        : undefined;
      const conflict = contradicts
        ? await pinApprovedDecision(
            db,
            actor,
            entry.workspaceId,
            entry.id,
            contradicts,
          )
        : undefined;
      found.push({
        workspaceId: entry.workspaceId,
        role,
        item: {
          ...rest,
          pin: `${entry.trust}|v${entry.version}`,
          ...(revision ? { revises: revision } : {}),
          ...(conflict ? { contradicts: conflict } : {}),
          ...(save_to === undefined ? {} : { saveTo: save_to }),
          ...(memory_type === undefined ? {} : { memoryType: memory_type }),
          ...(retype ? { retype } : {}),
          ...(file ? { file } : {}),
        },
      });
    }
  }
  const workspaceId = found[0]!.workspaceId;
  if (found.some((f) => f.workspaceId !== workspaceId)) {
    throw new HttpError(
      400,
      "invalid_request",
      "All items must be in one brain.",
      {
        field: "items",
      },
    );
  }
  return {
    workspaceId,
    role: found[0]!.role,
    pinned: found.map((f) => f.item),
  };
}

export async function createApproval(
  db: Db,
  ctx: CallContext,
  body: ApprovalCreateRequest,
  assertWriter: (role: Role) => void,
  now: Date,
): Promise<ApprovalRow> {
  const { actor } = ctx;
  const { workspaceId, role, pinned } = await resolveItems(
    db,
    actor,
    body,
    now,
  );
  assertWriter(role);
  const author = authorOf(actor);
  const [open] = await db
    .select({ n: count() })
    .from(approvalRequests)
    .where(
      and(
        eq(approvalRequests.onBehalfOf, personOf(actor)),
        eq(approvalRequests.author, author),
        eq(approvalRequests.status, "pending"),
        gt(approvalRequests.expiresAt, now),
      ),
    );
  if ((open?.n ?? 0) >= APPROVAL_CAPS.openPerActor) {
    throw new HttpError(
      429,
      "too_many_open",
      "Too many approval requests are waiting; let the person answer them first.",
    );
  }
  const requester = requesterDetails(ctx);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(approvalRequests)
      .values({
        workspaceId,
        authorKind: actor.kind,
        author,
        onBehalfOf: personOf(actor),
        ...(requester &&
          actor.kind === "agent" && {
            requesterClientId: requester.requester_client_id,
            requesterProfileId: requester.requester_profile_id,
            requesterHatId: actor.hat?.id ?? null,
          }),
        reason: body.reason,
        items: pinned,
        createdAt: now,
        expiresAt: new Date(now.getTime() + APPROVAL_CAPS.ttlMinutes * 60_000),
      })
      .returning();
    const who = auditActor(actor);
    await writeAudit(tx, {
      workspaceId,
      actor: who.actor,
      action: "approval.request",
      targetId: row!.id,
      details: {
        ...who.details,
        ...requester,
        items: pinned.length,
      },
    });
    return row!;
  });
}

/** One request the caller may see: their person is a member of its brain. Else 404. */
export async function findApproval(
  db: DbOrTx,
  ctx: CallContext,
  id: string,
  forUpdate = false,
): Promise<{ row: ApprovalRow; role: Role; requester: boolean }> {
  const query = db
    .select()
    .from(approvalRequests)
    .where(eq(approvalRequests.id, id));
  const [row] = await (forUpdate ? query.for("update") : query);
  if (!row) throw notFound();
  const role = await memberRole(db, row.workspaceId, ctx.actor);
  if (!role) throw notFound();
  const visibility = await approvalVisibility(db, ctx, row);
  if (!visibility) throw notFound();
  return { ...visibility, role };
}

/** Requests in every brain the person is a member of that match `where`, newest first. */
function listInBrains(db: Db, ctx: CallContext, where: SQL | undefined) {
  return db
    .select({ request: approvalRequests })
    .from(approvalRequests)
    .innerJoin(
      members,
      and(
        eq(members.workspaceId, approvalRequests.workspaceId),
        membershipFor(personOf(ctx.actor)),
      ),
    )
    .where(where)
    .orderBy(desc(approvalRequests.createdAt), desc(approvalRequests.id))
    .limit(200)
    .then(async (rows) => {
      const visible = [];
      for (const { request } of rows) {
        const visibility = await approvalVisibility(db, ctx, request);
        if (visibility) visible.push(visibility);
        if (visible.length === 50) break;
      }
      return visible;
    });
}

/** Pending requests in every brain the person is a member of, newest first. */
export function listPending(db: Db, ctx: CallContext, now: Date) {
  return listInBrains(
    db,
    ctx,
    and(
      eq(approvalRequests.status, "pending"),
      gt(approvalRequests.expiresAt, now),
    ),
  );
}

/**
 * Every request made in the last `hours` in the person's brains, whatever its status (D74), so
 * an agent that lost a request's id (a new chat) can still find out what the person answered.
 */
export function listRecent(db: Db, ctx: CallContext, now: Date, hours: number) {
  return listInBrains(
    db,
    ctx,
    gt(approvalRequests.createdAt, new Date(now.getTime() - hours * 3_600_000)),
  );
}
