// Keeper modes and schedules (D65): how each Keeper is allowed to run, and when. A schedule is a
// preset (never a cron string): every N hours, daily at a time, or weekly on chosen days at a
// time, in the person's time zone. The heartbeat checks in hourly, so a slot runs within the hour
// after its time; missed slots collapse into one run (no catch-up bursts).
import { z } from "zod";

export const KEEPER_SLUGS = [
  "secretary",
  "librarian",
  "coach",
  "consolidator",
] as const;
export type KeeperSlug = (typeof KEEPER_SLUGS)[number];
export const KeeperSlugSchema = z.enum(KEEPER_SLUGS);

/** ask: each job waits for the person's Approve; auto: jobs run on their own; off: none queued. */
export const KEEPER_MODES = ["ask", "auto", "off"] as const;
export type KeeperMode = (typeof KEEPER_MODES)[number];

export const SCHEDULE_KINDS = ["none", "hourly", "daily", "weekly"] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

export const EVERY_HOURS = [1, 2, 3, 4, 6, 8, 12];
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const ScheduleSchema = z
  .object({
    kind: z.enum(SCHEDULE_KINDS),
    /** hourly: run every this many hours (1, 2, 3, 4, 6, 8, 12). */
    every_hours: z
      .number()
      .int()
      .refine((n) => EVERY_HOURS.includes(n), "Pick 1, 2, 3, 4, 6, 8 or 12."),
    /** daily and weekly: local time "HH:MM". */
    at: z.string().regex(TIME),
    /** weekly: days 0 (Sunday) to 6, at least one. */
    days: z.array(z.number().int().min(0).max(6)).max(7),
  })
  .refine((s) => s.kind !== "weekly" || s.days.length > 0, {
    message: "Pick at least one day.",
    path: ["days"],
  });
export type Schedule = z.infer<typeof ScheduleSchema>;

export interface KeeperDefaults {
  mode: KeeperMode;
  schedule: Schedule;
}

const none = { every_hours: 1, at: "08:00", days: [] as number[] };

/** Where each Keeper starts (D65): Ask me for all, with these schedules. */
export const KEEPER_DEFAULTS: Record<KeeperSlug, KeeperDefaults> = {
  secretary: {
    mode: "ask",
    schedule: { ...none, days: [], kind: "daily", at: "08:00" },
  },
  librarian: { mode: "ask", schedule: { ...none, days: [], kind: "none" } },
  coach: {
    mode: "ask",
    schedule: { ...none, kind: "weekly", at: "18:00", days: [0] },
  },
  consolidator: {
    mode: "ask",
    schedule: { ...none, days: [], kind: "daily", at: "03:00" },
  },
};

export const KeeperSettingsUpdateSchema = z
  .object({
    mode: z.enum(KEEPER_MODES).optional(),
    schedule: ScheduleSchema.optional(),
    paused: z.boolean().optional(),
  })
  .strict();
export type KeeperSettingsUpdate = z.infer<typeof KeeperSettingsUpdateSchema>;

/** A proposed change (D81) waits as `proposed` until the person approves or rejects it. */
export type KeeperProposalStatus = "proposed" | "approved" | "rejected";

export const TimeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone.");

interface Local {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The wall clock in `tz` at `instant`. */
export function localParts(instant: Date, tz: string): Local {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
    weekday: WEEKDAYS.indexOf(get("weekday")),
  };
}

/** The instant whose wall clock in `tz` reads this date and time (DST-safe within an hour). */
function zoned(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  tz: string,
): Date {
  const want = Date.UTC(y, mo - 1, d, h, mi);
  let guess = want;
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(guess), tz);
    const got = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    if (got === want) break;
    guess += want - got;
  }
  return new Date(guess);
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Every slot of the schedule in (from, to], oldest first; at most `limit`. */
function slotsBetween(
  s: Schedule,
  tz: string,
  from: Date,
  to: Date,
  limit: number,
): Date[] {
  const out: Date[] = [];
  if (s.kind === "none" || to <= from) return out;
  if (s.kind === "hourly") {
    for (
      let t = Math.floor(from.getTime() / HOUR) * HOUR;
      t <= to.getTime();
      t += HOUR
    ) {
      if (t <= from.getTime()) continue;
      if (localParts(new Date(t), tz).hour % s.every_hours === 0) {
        out.push(new Date(t));
        if (out.length >= limit) break;
      }
    }
    return out;
  }
  const [h, mi] = s.at.split(":").map(Number) as [number, number];
  for (let t = from.getTime() - DAY; t <= to.getTime() + DAY; t += DAY) {
    const day = localParts(new Date(t), tz);
    if (s.kind === "weekly" && !s.days.includes(day.weekday)) continue;
    const slot = zoned(day.year, day.month, day.day, h, mi, tz);
    if (slot > from && slot <= to && !out.some((o) => +o === +slot)) {
      out.push(slot);
      if (out.length >= limit) break;
    }
  }
  return out.sort((a, b) => +a - +b);
}

/** The newest slot at or before `now` and after `since` (null when none): what is due now. */
export function dueSlot(
  s: Schedule,
  tz: string,
  since: Date,
  now: Date,
): Date | null {
  const from = new Date(Math.max(+since, +now - 8 * DAY));
  const slots = slotsBetween(s, tz, from, now, 400);
  return slots.at(-1) ?? null;
}

/** The first slot after `now`, or null for a schedule that never runs. */
export function nextSlot(s: Schedule, tz: string, now: Date): Date | null {
  return slotsBetween(s, tz, now, new Date(+now + 8 * DAY), 1)[0] ?? null;
}

/** "Every 2 hours", "Daily at 08:00", "Sun, Wed at 18:00", "Only when there is work". */
export function describeSchedule(s: Schedule): string {
  if (s.kind === "none") return "Only when there is work";
  if (s.kind === "hourly")
    return s.every_hours === 1 ? "Every hour" : `Every ${s.every_hours} hours`;
  if (s.kind === "daily") return `Daily at ${s.at}`;
  const days = [...s.days].sort().map((d) => WEEKDAYS[d]);
  return `${days.length === 7 ? "Every day" : days.join(", ")} at ${s.at}`;
}

/** Quiet hours for pushes (D65): none from 22:00 to 07:00 in the person's time zone. */
export function isQuietHour(now: Date, tz: string): boolean {
  const h = localParts(now, tz).hour;
  return h >= 22 || h < 7;
}
