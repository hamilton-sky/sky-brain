// What the brain says needs attention and where work stopped (D82): read-only tools across the
// brain's parts. They call the same use cases as `/api/v1/insights`, as the bound caller, so an
// agent under an identity sees only that identity's work (D80).
import type { McpServer } from "@modelcontextprotocol/server";
import { HealthQuerySchema } from "@sky-brain/shared/health";
import {
  HandoffRequestSchema,
  ResumeQuerySchema,
} from "@sky-brain/shared/handoffs";
import { z } from "zod";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { leaveHandoff } from "@sky-brain/board/handoffs/handoffs";
import { healthReport } from "@sky-brain/insights/health/health";
import { resume } from "@sky-brain/insights/resume/resume";
import type { Core, Run } from "./core.ts";
import { identityArgs, identityOf, type CallFor } from "./hat-lens.ts";
import { READ, toToolResult, WRITE } from "./tool-result.ts";

export function registerInsightsTools(
  server: McpServer,
  core: Core,
  run: Run,
  runFor: CallFor,
): void {
  const { db, now } = core;
  server.registerTool(
    "health",
    {
      title: "Brain health",
      description:
        "The brain's health report: for agents (heartbeat, Keeper jobs nobody picks up), " +
        "projects (failed and blocked tasks, abandoned goals, drafts and new tasks waiting), " +
        "approvals (pending, expiring, expired unanswered), memory (Inbox backlog, old " +
        "proposals, items about to fade, duplicates, claims without evidence) and knowledge " +
        "(open questions), each ok, warn or alert with findings and refs. workspace_id " +
        "defaults to the brain chosen for this connection.",
      inputSchema: HealthQuerySchema,
      annotations: READ,
    },
    async (args) =>
      toToolResult(
        await run((ctx) => {
          const q = parseRequest(HealthQuerySchema, args);
          return healthReport(db, ctx, q.workspace_id, now());
        }),
      ),
  );

  server.registerTool(
    "resume",
    {
      title: "Resume where work stopped",
      description:
        "One briefing to continue a project in any app: the last handoff (what was done, in " +
        "progress, blocked, decided, next), the Board's recently done, in-progress, failed and " +
        "ready tasks, what waits for the person, recent decisions, health findings that touch " +
        "the project, a next recommended action and evidence links, plus `text` ready to show. " +
        'Name the project by project_id or by name (`project: "sky brain"`); with neither, the ' +
        "project with the newest activity.",
      inputSchema: z.object({ ...ResumeQuerySchema.shape, ...identityArgs }),
      annotations: READ,
    },
    async ({ identity, hat, ...args }) =>
      toToolResult(
        await (
          await runFor(identityOf({ identity, hat }))
        )((ctx) =>
          resume(
            db,
            ctx,
            parseRequest(ResumeQuerySchema, args),
            now(),
            (c, q, t) => core.entries.search(c, q, t),
          ),
        ),
      ),
  );

  server.registerTool(
    "handoff",
    {
      title: "Leave a handoff",
      description:
        "Leaves a note on a project where this session stopped, so the next session (any app, " +
        "any model) can `resume`: summary, done, in_progress, blocked, decisions, next (one " +
        "step), refs (PRs, commits, entry:/goal:/task: ids), branch, goal_id. It needs no " +
        "approval and is never edited; the next handoff supersedes it. Lasting decisions still " +
        "go through capture.",
      inputSchema: z.object({ ...HandoffRequestSchema.shape, ...identityArgs }),
      annotations: WRITE,
    },
    async ({ identity, hat, ...args }) =>
      toToolResult(
        await (
          await runFor(identityOf({ identity, hat }))
        )(
          (ctx) =>
            leaveHandoff(
              db,
              ctx,
              parseRequest(HandoffRequestSchema, args),
              now(),
            ),
          { write: true },
        ),
      ),
  );
}
