// The daily briefing and agent performance (D85): what moved, what waits for the person, what is
// stuck, and how each agent is doing, across every project the caller may see.
import { z } from "zod";
import { IdSchema } from "./scope.ts";
import type { HealthLevel, HealthFinding } from "./health.ts";
import type { ResumeTask } from "./handoffs.ts";

export const BriefingQuerySchema = z.strictObject({
  workspace_id: IdSchema.optional(),
  /** How far back "what moved" looks, in days. Default 1. */
  days: z.coerce.number().int().min(1).max(30).default(1),
});
export type BriefingQuery = z.infer<typeof BriefingQuerySchema>;

export const PerformanceQuerySchema = z.strictObject({
  workspace_id: IdSchema.optional(),
  /** The window, in days. Default 30. */
  days: z.coerce.number().int().min(1).max(90).default(30),
});
export type PerformanceQuery = z.infer<typeof PerformanceQuerySchema>;

export interface AgentPerformance {
  /** `mcp/claude.ai/builder`: app and signing role (D69). */
  agent: string;
  claimed: number;
  done: number;
  failed: number;
  released: number;
  expired: number;
  redone: number;
  /** done / (done + failed), or null with nothing finished. */
  success_rate: number | null;
  proposals: { approved: number; rejected: number; pending: number };
  /** rejected / (approved + rejected), or null with nothing decided. */
  rejection_rate: number | null;
  /** Approved lessons that are this agent's skills (D54). */
  lessons: number;
  /**
   * Did the mistakes stop after the newest lesson? Failures per claim before and after it, in the
   * window; null when there is no lesson or no claim on that side.
   */
  failure_rate_before_lesson: number | null;
  failure_rate_after_lesson: number | null;
  last_at: string | null;
  /** One plain line: "Finished 12 of 14; 1 proposal rejected." */
  note: string;
}

export interface BriefingProject {
  id: string;
  name: string;
  done: ResumeTask[];
  in_progress: ResumeTask[];
  blocked: ResumeTask[];
  waiting_for_person: { goal_id: string; title: string; why: string }[];
  last_handoff: {
    author: string;
    summary: string;
    next: string;
    at: string;
  } | null;
}

export interface Briefing {
  workspace_id: string;
  generated_at: string;
  days: number;
  level: HealthLevel;
  /** The few things that matter now, most urgent first. */
  priorities: string[];
  /** Alerts and warnings from the health report (D82). */
  attention: HealthFinding[];
  projects: BriefingProject[];
  pending_approvals: number;
  recent_decisions: { entry_id: string; title: string; state: string }[];
  agents: AgentPerformance[];
  text: string;
}
