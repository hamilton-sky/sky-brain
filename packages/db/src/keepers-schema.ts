// Keeper settings and the heartbeat (D65), one brain at a time. Only people write settings; the
// heartbeat row is written by the connected routine's check-in. A Keeper with no settings row
// runs on its defaults (KEEPER_DEFAULTS in packages/shared/src/keeper-schedule.ts).
import type { KeeperMode, Schedule } from "@sky-brain/shared/keeper-schedule";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { at } from "./columns.ts";
import { workspaces } from "./schema.ts";

export const keeperSettings = pgTable(
  "keeper_settings",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    keeper: text("keeper").notNull(),
    mode: text("mode").$type<KeeperMode>().notNull(),
    schedule: jsonb("schedule").$type<Schedule>().notNull(),
    paused: boolean("paused").notNull().default(false),
    /** The newest schedule slot already turned into a job: a slot is queued once. */
    lastSlotAt: at("last_slot_at"),
    updatedBy: text("updated_by"),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.keeper] }),
    check("keeper_settings_mode", sql`${t.mode} in ('ask', 'auto', 'off')`),
  ],
);

export const keeperHeartbeats = pgTable("keeper_heartbeats", {
  workspaceId: uuid("workspace_id")
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  /** The person's time zone for schedules and quiet hours; UTC until the page sets it. */
  timeZone: text("time_zone").notNull().default("UTC"),
  lastSeenAt: at("last_seen_at"),
  lastSeenBy: text("last_seen_by"),
  /** Pushes sent today (in the person's zone), capped at 3 (D65). */
  pushDay: date("push_day"),
  pushCount: integer("push_count").notNull().default(0),
});
