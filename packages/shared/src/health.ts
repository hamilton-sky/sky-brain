// The brain's health report (D82): one read that says what needs the person's attention across
// agents, projects, approvals and memory, so a stopped Keeper or an abandoned goal shows up on
// the home screen and in every agent's `resume` without anyone going to look for it.
import { z } from "zod";
import { IdSchema } from "./scope.ts";

export const HealthQuerySchema = z
  .object({ workspace_id: IdSchema.optional() })
  .strict();

export const HEALTH_AREAS = [
  "agents",
  "projects",
  "approvals",
  "memory",
  "knowledge",
] as const;
export type HealthArea = (typeof HEALTH_AREAS)[number];

/** ok: nothing to do. warn: worth a look this week. alert: something stopped or is lost. */
export const HEALTH_LEVELS = ["ok", "warn", "alert"] as const;
export type HealthLevel = (typeof HEALTH_LEVELS)[number];

/** One finding: a short line, how bad it is, and what it is about. */
export interface HealthFinding {
  /** Stable code, e.g. `heartbeat_stale`, for links and tests. */
  code: string;
  level: Exclude<HealthLevel, "ok">;
  /** One plain sentence for the person. */
  text: string;
  /** What it is about: `goal:<id>`, `task:<id>`, `entry:<id>`, `approval:<id>`, `keeper:<slug>`. */
  refs: string[];
}

export interface HealthIndicator {
  area: HealthArea;
  level: HealthLevel;
  /** One line: "Heartbeat last checked in 3 days ago" or "All good". */
  headline: string;
  findings: HealthFinding[];
}

export interface HealthReport {
  workspace_id: string;
  checked_at: string;
  /** The worst level among the indicators. */
  level: HealthLevel;
  indicators: HealthIndicator[];
}

/** Thresholds, in one place so the book and the tests quote the same numbers. */
export const HEALTH_LIMITS = {
  /** The heartbeat runs a few times a day; two missed check-ins is a stop. */
  heartbeatStaleHours: 12,
  /** A ready Keeper job nobody claimed for this long means no routine is picking jobs up. */
  keeperJobWaitHours: 24,
  /** Failed tasks this recent are listed. */
  failedLookbackDays: 7,
  /** An approved goal with work left and no task activity for this long is abandoned. */
  abandonedDays: 14,
  /** A draft goal waiting for the person this long. */
  draftWaitDays: 3,
  /** A pending approval request this close to expiring. */
  expiringMinutes: 15,
  /** A proposed entry nobody decided for this long. */
  proposalStaleDays: 7,
  /** More proposed Inbox items than this is a backlog. */
  inboxBacklog: 20,
  /** Findings listed per area; the headline still counts them all. */
  findingsPerArea: 8,
} as const;

/** The worst of several levels. */
export function worstLevel(levels: HealthLevel[]): HealthLevel {
  if (levels.includes("alert")) return "alert";
  if (levels.includes("warn")) return "warn";
  return "ok";
}

/** An indicator from its findings: level is the worst finding, headline the first or "All good". */
export function indicatorOf(
  area: HealthArea,
  findings: HealthFinding[],
  okHeadline = "All good",
): HealthIndicator {
  const sorted = [...findings].sort((a, b) =>
    a.level === b.level ? 0 : a.level === "alert" ? -1 : 1,
  );
  const level = worstLevel(sorted.map((f) => f.level));
  const head = sorted[0]?.text ?? okHeadline;
  const more = sorted.length > 1 ? ` (+${sorted.length - 1} more)` : "";
  return {
    area,
    level,
    headline: level === "ok" ? okHeadline : head + more,
    findings: sorted.slice(0, HEALTH_LIMITS.findingsPerArea),
  };
}
