// Session continuity (D83): `handoff` leaves a note where a session stopped; `resume` answers
// "where did we leave off, what matters now, what needs the person" for one project, so any app
// (Claude, Codex, Muse...) continues the work without the person repeating it.
import { z } from "zod";
import { IdSchema } from "./scope.ts";
import type { HealthFinding, HealthLevel } from "./health.ts";

export const HANDOFF_CAPS = {
  summary: 600,
  next: 600,
  item: 300,
  items: 10,
  refs: 20,
  ref: 2048,
} as const;

const item = z.string().trim().min(1).max(HANDOFF_CAPS.item);
const list = z.array(item).max(HANDOFF_CAPS.items).optional();

export const HandoffRequestSchema = z.strictObject({
  project_id: IdSchema,
  goal_id: IdSchema.optional(),
  /** What this session was about, in a few sentences. */
  summary: z.string().trim().min(1).max(HANDOFF_CAPS.summary),
  done: list,
  in_progress: list,
  blocked: list,
  /** Decisions made in the session (capture the lasting ones too). */
  decisions: list,
  /** The one next step the next session should take. */
  next: z.string().trim().min(1).max(HANDOFF_CAPS.next),
  /** Evidence: PR links, commits, `entry:<id>`, `goal:<id>`, `task:<id>`. */
  refs: z
    .array(z.string().trim().min(1).max(HANDOFF_CAPS.ref))
    .max(HANDOFF_CAPS.refs)
    .optional(),
  branch: z.string().trim().min(1).max(200).optional(),
});
export type HandoffRequest = z.infer<typeof HandoffRequestSchema>;

export interface Handoff {
  id: string;
  project_id: string;
  goal_id: string | null;
  author_kind: "human" | "agent";
  /** `mcp/claude.ai/builder`, `mcp/chatgpt.com`, or the person's id. */
  author: string;
  summary: string;
  done: string[];
  in_progress: string[];
  blocked: string[];
  decisions: string[];
  next: string;
  refs: string[];
  branch: string | null;
  /** Set when the text was held: an agent sees the note withheld. */
  quarantined_because: string | null;
  created_at: string;
}

/**
 * `project_id`, or `project` as a name or slug ("sky brain"). With neither, the project the
 * caller touched last.
 */
export const ResumeQuerySchema = z.strictObject({
  workspace_id: IdSchema.optional(),
  project_id: IdSchema.optional(),
  project: z.string().trim().min(1).max(200).optional(),
});
export type ResumeQuery = z.infer<typeof ResumeQuerySchema>;

export interface ResumeTask {
  task_id: string;
  goal_id: string;
  goal: string;
  title: string;
  /** Who holds it (in progress), why it failed, or the proof of a done task. */
  note: string | null;
  at: string;
}

export interface ResumeDecision {
  entry_id: string;
  title: string;
  summary: string;
  trust: string;
  updated_at: string;
}

export interface Resume {
  workspace_id: string;
  project: { id: string; name: string; slug: string };
  /** Other projects with work in the last week, so the agent can offer them. */
  other_projects: { id: string; name: string; last_activity: string }[];
  last_handoff: Handoff | null;
  /** Older handoffs, newest first (at most 2). */
  earlier_handoffs: Handoff[];
  recently_done: ResumeTask[];
  in_progress: ResumeTask[];
  blocked: ResumeTask[];
  /** Drafts and new tasks that wait for the person's approval. */
  waiting_for_person: { goal_id: string; title: string; why: string }[];
  /** The tasks that may be claimed now, first is next. */
  ready: ResumeTask[];
  recent_decisions: ResumeDecision[];
  health: { level: HealthLevel; findings: HealthFinding[] };
  /** One line: what to do next, and why. */
  next_action: string;
  /** Links the briefing rests on. */
  evidence: string[];
  /** The whole briefing as fenced, quoted markdown, ready to show. */
  text: string;
}
