// Each Keeper's mode and schedule in one brain, and the brain's heartbeat row (D65). A Keeper with
// no settings row runs on its defaults. Only people change settings (the router checks it).
import {
  isQuietHour,
  KEEPER_DEFAULTS,
  KEEPER_SLUGS,
  localParts,
  type KeeperMode,
  type KeeperSettingsUpdate,
  type KeeperSlug,
  type Schedule,
} from "@sky-brain/shared/keeper-schedule";
import { and, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { keeperHeartbeats, keeperSettings } from "@sky-brain/db/schema";

export interface KeeperState {
  keeper: KeeperSlug;
  mode: KeeperMode;
  schedule: Schedule;
  paused: boolean;
  lastSlotAt: Date | null;
}

/** All four Keepers of a brain, each from its row or its defaults. */
export async function keeperStates(
  db: DbOrTx,
  workspaceId: string,
): Promise<KeeperState[]> {
  const rows = await db
    .select()
    .from(keeperSettings)
    .where(eq(keeperSettings.workspaceId, workspaceId));
  return KEEPER_SLUGS.map((keeper) => {
    const row = rows.find((r) => r.keeper === keeper);
    const d = KEEPER_DEFAULTS[keeper];
    return {
      keeper,
      mode: row?.mode ?? d.mode,
      schedule: row?.schedule ?? d.schedule,
      paused: row?.paused ?? false,
      lastSlotAt: row?.lastSlotAt ?? null,
    };
  });
}

export async function keeperState(
  db: DbOrTx,
  workspaceId: string,
  keeper: KeeperSlug,
): Promise<KeeperState> {
  return (await keeperStates(db, workspaceId)).find(
    (s) => s.keeper === keeper,
  )!;
}

/**
 * Holds one Keeper of one brain until the transaction ends (D81), so a change on the Schedules
 * page and a yes to a proposal for the same Keeper can't interleave. Taking it twice is fine.
 */
export async function lockKeeper(
  tx: DbOrTx,
  workspaceId: string,
  keeper: KeeperSlug,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`keeper:${workspaceId}:${keeper}`}))`,
  );
}

/** Writes a Keeper's row (made from its defaults the first time). People only: the caller checks. */
export async function saveKeeper(
  db: DbOrTx,
  workspaceId: string,
  keeper: KeeperSlug,
  change: KeeperSettingsUpdate & { lastSlotAt?: Date },
  by: string | null,
  now: Date,
): Promise<KeeperState> {
  const was = await keeperState(db, workspaceId, keeper);
  const next = {
    mode: change.mode ?? was.mode,
    schedule: change.schedule ?? was.schedule,
    paused: change.paused ?? was.paused,
    lastSlotAt: change.lastSlotAt ?? was.lastSlotAt,
  };
  await db
    .insert(keeperSettings)
    .values({ workspaceId, keeper, ...next, updatedBy: by, updatedAt: now })
    .onConflictDoUpdate({
      target: [keeperSettings.workspaceId, keeperSettings.keeper],
      set: { ...next, ...(by ? { updatedBy: by } : {}), updatedAt: now },
    });
  return { keeper, ...next };
}

/** The brain's heartbeat row, made with UTC the first time. */
export async function heartbeatRow(db: DbOrTx, workspaceId: string) {
  await db
    .insert(keeperHeartbeats)
    .values({ workspaceId })
    .onConflictDoNothing();
  const [row] = await db
    .select()
    .from(keeperHeartbeats)
    .where(eq(keeperHeartbeats.workspaceId, workspaceId));
  return row!;
}

export async function setTimeZone(
  db: DbOrTx,
  workspaceId: string,
  timeZone: string,
): Promise<void> {
  await heartbeatRow(db, workspaceId);
  await db
    .update(keeperHeartbeats)
    .set({ timeZone })
    .where(eq(keeperHeartbeats.workspaceId, workspaceId));
}

/** A push to the person's phone; the app passes approvals' web push (board cannot import it). */
export type KeeperNotify = (
  db: DbOrTx,
  userId: string,
  message: { title: string; body: string; path: string; items: number },
) => Promise<void>;

export const PUSHES_PER_DAY = 3;

/**
 * Tells the person a Keeper asks to run (D65): at most 3 pushes a day and none in quiet hours
 * (22:00 to 07:00 in their zone). A skipped push still leaves the job waiting on the page.
 * Returns whether it was sent.
 */
export async function pushAsk(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  now: Date,
  notify: KeeperNotify,
): Promise<boolean> {
  const row = await heartbeatRow(db, workspaceId);
  if (isQuietHour(now, row.timeZone)) return false;
  const p = localParts(now, row.timeZone);
  const today = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
  const count = row.pushDay === today ? row.pushCount : 0;
  if (count >= PUSHES_PER_DAY) return false;
  await db
    .update(keeperHeartbeats)
    .set({ pushDay: today, pushCount: count + 1 })
    .where(
      and(
        eq(keeperHeartbeats.workspaceId, workspaceId),
        eq(keeperHeartbeats.pushCount, row.pushCount),
      ),
    );
  await notify(db, userId, {
    title: "sky-brain",
    body: "A Keeper is asking to run.",
    path: "/schedules",
    items: 1,
  }).catch(() => undefined);
  return true;
}
