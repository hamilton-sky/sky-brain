// The Keepers' schedules for agents (D81): read each Keeper's mode and schedule, and propose a
// change the person approves on sky-brain's page. Reading is open to every member of the brain;
// a proposal changes nothing until the person says yes through request_approval (hard rule 3).
import type { McpServer } from "@modelcontextprotocol/server";
import {
  KeeperSettingsUpdateSchema,
  KeeperSlugSchema,
} from "@sky-brain/shared/keeper-schedule";
import { KeepersQuerySchema } from "@sky-brain/shared/keepers";
import { IdSchema } from "@sky-brain/shared/scope";
import { z } from "zod";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import {
  keepersView,
  proposeKeeperChange,
} from "@sky-brain/board/keepers/keepers-use-cases";
import type { Core, Run } from "./core.ts";
import { READ, toToolResult, WRITE } from "./tool-result.ts";

const ProposeKeeperChangeSchema = z
  .object({
    workspace_id: IdSchema.optional(),
    keeper: KeeperSlugSchema,
    ...KeeperSettingsUpdateSchema.shape,
  })
  .strict();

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

  server.registerTool(
    "propose_keeper_change",
    {
      title: "Propose a Keeper schedule change",
      description:
        "Proposes a change to one Keeper's mode (ask, auto, off), schedule or pause. It " +
        "changes nothing by itself: it returns a proposal id, and the change applies only " +
        "when the person approves it. Ask them with request_approval { items: [{ kind: " +
        '"keeper_change", id }] } and send them the link. Send only the settings to change. ' +
        "A schedule is { kind: none | hourly | daily | weekly, every_hours: 1, 2, 3, 4, 6, 8 " +
        'or 12, at: "HH:MM" in the brain\'s time zone, days: 0 (Sunday) to 6 }, all four ' +
        "fields always.",
      inputSchema: ProposeKeeperChangeSchema,
      annotations: WRITE,
    },
    async (args) =>
      toToolResult(
        await run(
          (ctx) => {
            const { workspace_id, keeper, ...change } = parseRequest(
              ProposeKeeperChangeSchema,
              args,
            );
            if (Object.keys(change).length === 0) {
              throw new HttpError(
                400,
                "invalid_request",
                "Name at least one of mode, schedule or paused.",
              );
            }
            return proposeKeeperChange(
              db,
              ctx,
              keeper,
              change,
              workspace_id,
              now(),
            );
          },
          { write: true },
        ),
      ),
  );
}
