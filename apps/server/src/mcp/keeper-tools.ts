// The Keepers' schedules for agents (D81): read each Keeper's mode and schedule, and propose a
// change the person approves on sky-brain's page. Reading is open to every member of the brain;
// a proposal changes nothing until the person says yes through request_approval (hard rule 3).
import type { McpServer } from "@modelcontextprotocol/server";
import { KeepersQuerySchema } from "@sky-brain/shared/keepers";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { keepersView } from "@sky-brain/board/keepers/keepers-use-cases";
import type { Core, Run } from "./core.ts";
import { READ, toToolResult } from "./tool-result.ts";

export function registerKeeperTools(
  server: McpServer,
  core: Core,
  run: Run,
): void {
  const { db, now } = core;
  server.registerTool(
    "list_keeper_schedules",
    {
      title: "List Keeper schedules",
      description:
        "Lists the brain's four Keepers (Secretary, Librarian, Coach, Consolidator), as the " +
        "Schedules page shows them: each one's mode (ask: Ask me, auto: On its own, off), " +
        "schedule, whether it is paused, when its last job was done and when it is next due, " +
        "and the jobs waiting for the person. Also the brain's time zone and when the " +
        "heartbeat last checked in. workspace_id defaults to the brain chosen for this " +
        "connection.",
      inputSchema: KeepersQuerySchema,
      annotations: READ,
    },
    async (args) =>
      toToolResult(
        await run((ctx) => {
          const q = parseRequest(KeepersQuerySchema, args);
          return keepersView(db, ctx, q.workspace_id, now());
        }),
      ),
  );
}
