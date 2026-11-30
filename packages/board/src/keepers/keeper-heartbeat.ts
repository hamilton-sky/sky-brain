// The heartbeat (D65, D68): the person's routine checks in a few times a day, and the server queues
// what is due.
// sky-brain still never runs anything: the check-in only writes jobs on the Board and answers
// which ones may run now; the routine claims them with claim_task like any other task.
import type { Actor } from "@sky-brain/shared/actor";
import { dueSlot, type KeeperSlug } from "@sky-brain/shared/keeper-schedule";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { auditActor } from "@sky-brain/kernel/actor/keys";
import type { DbOrTx } from "@sky-brain/db/client";
import { goals, keeperHeartbeats, tasks } from "@sky-brain/db/schema";
import { SCHEDULED, TRIAGE_INBOX } from "./keeper-catalog.ts";
import { keepersProject, queueKeeperJob } from "./keeper-jobs.ts";
import { heartbeatRow, keeperStates, saveKeeper } from "./keeper-settings.ts";
import {
  INBOX_WAIT_MS,
  inboxWaiting,
  secretaryRested,
} from "./keeper-triggers.ts";

/**
 * How far back a Keeper's first check-in looks for a slot (D68). The routine may run only a few
 * times a day, so a slot hours before the first check-in still counts; later ones start from the
 * Keeper's last slot.
 */
const FIRST_LOOK_MS = 12 * 3_600_000;

export interface HeartbeatJob {
  task_id: string;
  keeper: string;
  title: string;
}

export interface HeartbeatResult {
  keepers_project_id: string;
  time_zone: string;
  /** Jobs this check-in queued (some may wait for the person). */
  queued: { keeper: KeeperSlug; task_id: string; asks: boolean }[];
  /** Jobs that may run now: claim each with claim_task. */
  ready: HeartbeatJob[];
  /** Jobs waiting for the person's Approve on the Schedules page. */
  waiting_for_you: number;
}

/** Keepers jobs in this brain, pinned (ready) or not yet approved (waiting). */
async function pendingJobs(
  tx: DbOrTx,
  projectId: string,
  pinned: boolean,
): Promise<HeartbeatJob[]> {
  return tx
    .select({ task_id: tasks.id, keeper: tasks.lane, title: tasks.title })
    .from(tasks)
    .innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(
      and(
        eq(tasks.projectId, projectId),
        eq(tasks.status, "pending"),
        pinned
          ? and(
              isNotNull(tasks.approvedHash),
              eq(tasks.approvedHash, tasks.textHash),
              eq(goals.status, "approved"),
            )
          : isNull(tasks.approvedHash),
      ),
    )
    .orderBy(tasks.createdAt)
    .then((rows) => rows.map((r) => ({ ...r, keeper: r.keeper ?? "" })));
}

/** One check-in for a brain the caller is a member of (the router checks membership). */
export async function keeperHeartbeat(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  now: Date,
): Promise<HeartbeatResult> {
  const beat = await heartbeatRow(tx, workspaceId);
  await tx
    .update(keeperHeartbeats)
    .set({ lastSeenAt: now, lastSeenBy: auditActor(actor).actor })
    .where(eq(keeperHeartbeats.workspaceId, workspaceId));
  const tz = beat.timeZone;
  const queued: HeartbeatResult["queued"] = [];
  const inbox = await inboxWaiting(tx, workspaceId);
  // One Inbox card a day (D72): a Secretary job in the last day covers this check-in too.
  const secretaryDue = await secretaryRested(tx, workspaceId, now);
  for (const state of await keeperStates(tx, workspaceId)) {
    if (state.mode === "off" || state.paused) continue;
    const since = state.lastSlotAt ?? new Date(+now - FIRST_LOOK_MS);
    const slot = dueSlot(state.schedule, tz, since, now);
    // The Secretary's daily round and its 24-hour rule only matter when items wait.
    const stale =
      state.keeper === "secretary" &&
      inbox.oldest !== null &&
      +now - +inbox.oldest >= INBOX_WAIT_MS;
    const quietInbox = state.keeper === "secretary" && inbox.count === 0;
    if (slot)
      await saveKeeper(
        tx,
        workspaceId,
        state.keeper,
        { lastSlotAt: slot },
        null,
        now,
      );
    if ((!slot || quietInbox) && !stale) continue;
    if (state.keeper === "secretary" && !secretaryDue) continue;
    const job =
      state.keeper === "secretary" ? TRIAGE_INBOX : SCHEDULED[state.keeper];
    const result = await queueKeeperJob(tx, actor, workspaceId, job, now);
    if (result.queued) {
      queued.push({
        keeper: state.keeper,
        task_id: result.task_id,
        asks: result.asks,
      });
    }
  }
  const projectId = await keepersProject(tx, workspaceId);
  const ready = await pendingJobs(tx, projectId, true);
  const waiting = await pendingJobs(tx, projectId, false);
  return {
    keepers_project_id: projectId,
    time_zone: tz,
    queued,
    ready,
    waiting_for_you: waiting.length,
  };
}

/** For the Schedules page: when the routine last checked in. */
export async function lastSeen(
  tx: DbOrTx,
  workspaceId: string,
): Promise<{ at: Date | null; time_zone: string }> {
  const row = await heartbeatRow(tx, workspaceId);
  return { at: row.lastSeenAt, time_zone: row.timeZone };
}
