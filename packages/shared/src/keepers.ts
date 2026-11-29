// `/api/v1/keepers` (D64): the Schedules page's view of the four Keepers, the person's edits,
// and the heartbeat check-in. Schedule math lives in keeper-schedule.ts.
import { z } from "zod";
import { IdSchema } from "./scope.ts";
import {
  TimeZoneSchema,
  type KeeperMode,
  type KeeperSlug,
  type Schedule,
} from "./keeper-schedule.ts";

export const KeepersQuerySchema = z
  .object({ workspace_id: IdSchema.optional() })
  .strict();

export const TimeZoneRequestSchema = z
  .object({ workspace_id: IdSchema.optional(), time_zone: TimeZoneSchema })
  .strict();

export const HeartbeatRequestSchema = z
  .object({ workspace_id: IdSchema.optional() })
  .strict();

export interface KeeperJobWire {
  task_id: string;
  title: string;
  created_at: string;
}

export interface KeeperWire {
  keeper: KeeperSlug;
  name: string;
  mode: KeeperMode;
  schedule: Schedule;
  /** "Daily at 08:00", "Only when there is work". */
  schedule_text: string;
  paused: boolean;
  /** When the Keeper's newest job was done, or null. */
  last_run_at: string | null;
  /** The next schedule slot, or null when it only runs when there is work (or is off). */
  next_run_at: string | null;
  /** Jobs waiting for the person's Approve. */
  waiting: KeeperJobWire[];
  /** Jobs approved and waiting for the heartbeat to pick them up. */
  ready: number;
}

export interface KeepersView {
  workspace_id: string;
  time_zone: string;
  /** When the person's routine last checked in, or null when it never did. */
  heartbeat_at: string | null;
  keepers: KeeperWire[];
}
