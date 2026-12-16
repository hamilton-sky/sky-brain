// What the brain says needs attention and where work stopped (D82): read-only tools across the
// brain's parts. They call the same use cases as `/api/v1/insights`, as the bound caller, so an
// agent under an identity sees only that identity's work (D80).
import type { McpServer } from "@modelcontextprotocol/server";
import { HealthQuerySchema } from "@sky-brain/shared/health";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { healthReport } from "@sky-brain/insights/health/health";
import type { Core, Run } from "./core.ts";
import { READ, toToolResult } from "./tool-result.ts";

export function registerInsightsTools(
  server: McpServer,
  core: Core,
  run: Run,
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
}
