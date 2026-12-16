// The approval tools (D31): an agent asks the person to approve exact goals or entries and gets
// a link to sky-brain's own page, where the person decides in their own session. There is no
// tool that approves: a tool argument or chat text is never an approval (hard rule 3).
import type { McpServer } from "@modelcontextprotocol/server";
import {
  APPROVAL_CAPS,
  APPROVAL_ITEM_KINDS,
  ApprovalCreateRequestSchema,
  ApprovalListQuerySchema,
} from "@sky-brain/shared/approvals";
import { AgentSlugSchema } from "@sky-brain/shared/agents";
import { MEMORY_TYPES } from "@sky-brain/shared/memory";
import { IdSchema } from "@sky-brain/shared/scope";
import { z } from "zod";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { asQuery, type BoardResponse, type Core, type Run } from "./core.ts";
import { identityArgs, identityOf } from "./hat-lens.ts";
import { acknowledgeApprovalNotice } from "@sky-brain/approvals/approvals/approval-notices";
import { READ, toToolResult, WRITE } from "./tool-result.ts";

/**
 * Adds the absolute approval link next to the request's `path`. A new request also carries
 * `next_step`, because a link the person never sees cannot be approved.
 */
function withLink(
  res: BoardResponse,
  publicUrl: string,
  created = false,
): BoardResponse {
  const body = res.body as { approval?: { path?: string } } | null;
  const path = body?.approval?.path;
  if (!path) return res;
  const url = `${publicUrl}${path}`;
  return {
    ...res,
    body: {
      ...body,
      approval: { ...body.approval, url },
      ...(created
        ? {
            next_step: `Send the person this link now, in your reply: ${url}. Name what it approves and that it expires in ${APPROVAL_CAPS.ttlMinutes} minutes.`,
          }
        : {}),
    },
  };
}

/** Adds each request's absolute link, as `withLink` does for one. */
function withLinks(res: BoardResponse, publicUrl: string): BoardResponse {
  const body = res.body as {
    approvals?: { path?: string }[];
  } | null;
  if (!body?.approvals) return res;
  return {
    ...res,
    body: {
      approvals: body.approvals.map((a) =>
        a.path ? { ...a, url: `${publicUrl}${a.path}` } : a,
      ),
    },
  };
}

const approvalRole = AgentSlugSchema.optional().describe(
  "The role you signed the request with, if you specified one. Leave out to read as the app's fixed role or as the app when it has none.",
);

export function registerApprovalTools(
  server: McpServer,
  core: Core,
  run: Run,
  publicUrl: string,
): void {
  const { approvals, now } = core;
  server.registerTool(
    "request_approval",
    {
      title: "Ask the person to approve",
      description:
        "Asks the person to approve draft goals, proposed entries or Keeper changes (propose_keeper_change) you made, or to archive done goals. Returns a link: " +
        "send it to the person in the same reply and ask them to open it. They approve on the sky-brain page, " +
        "signed in; you cannot approve, and saying they agreed in the chat does not count. " +
        "A later successful tool call carries the decision. Use approval_status for item details and " +
        "ack_approval_notice once you have seen the decision. The request expires after " +
        `${APPROVAL_CAPS.ttlMinutes} minutes, and if an item changes before they answer, ` +
        "nothing is applied and you must ask again.",
      inputSchema: z.object({
        items: z
          .array(
            z.object({
              kind: z.enum(APPROVAL_ITEM_KINDS),
              id: IdSchema,
              revises: IdSchema.optional().describe(
                "For a proposed decision, the approved decision ID whose text this proposal revises.",
              ),
              contradicts: IdSchema.optional().describe(
                "For a proposed decision, the approved decision ID this proposal explicitly contradicts.",
              ),
              save_to: IdSchema.optional().describe(
                "Entries only: a memory_id (from list_memories) you suggest keeping it in, " +
                  "such as a part of Long-term memory. The person sees it preselected and may pick another. " +
                  "On an approved entry (an Inbox item already kept) it asks to keep it there too.",
              ),
              memory_type: z
                .enum(MEMORY_TYPES)
                .optional()
                .describe(
                  "Entries only: the memory type you suggest (episodic, semantic, procedural). " +
                    "On an approved entry it asks the person to re-type it.",
                ),
              archive: z
                .literal(true)
                .optional()
                .describe(
                  "Goals only: asks to archive a done goal (approved, every task done, still on the Board). " +
                    "A yes archives it; a no leaves it. Put every done goal in one request.",
                ),
            }),
          )
          .min(1)
          .max(APPROVAL_CAPS.items),
        ...identityArgs,
        reason: z
          .string()
          .min(1)
          .max(APPROVAL_CAPS.reason)
          .describe("One line: why these should be approved."),
      }),
      annotations: WRITE,
    },
    async ({ hat, identity, ...args }) =>
      toToolResult(
        withLink(
          await run(
            (ctx) =>
              approvals.request(
                ctx,
                parseRequest(ApprovalCreateRequestSchema, args),
                now(),
              ),
            { write: true, hat: identityOf({ hat, identity }) },
          ),
          publicUrl,
          true,
        ),
      ),
  );

  server.registerTool(
    "approval_status",
    {
      title: "Check an approval request",
      description:
        "Reads an approval request: pending, approved (at least one item applied), rejected, " +
        "expired or superseded (an item changed; ask again). An item the person already " +
        "decided elsewhere, such as on the board, shows that outcome. The person decides item by " +
        "item: read each item's outcome (approved, rejected or skipped) and saved_as (the " +
        "copy they kept in another memory).",
      inputSchema: z.object({
        id: IdSchema,
        role: approvalRole,
        ...identityArgs,
      }),
      annotations: READ,
    },
    async ({ id, role, ...lens }) =>
      toToolResult(
        withLink(
          await run((ctx) => approvals.get(ctx, id, now()), {
            role,
            hat: identityOf(lens),
          }),
          publicUrl,
        ),
      ),
  );

  server.registerTool(
    "list_approvals",
    {
      title: "List approval requests",
      description:
        "Lists the approval requests made in the person's brain in the last hours (default 24), " +
        "newest first, whatever their status: pending, approved, rejected, expired or superseded, " +
        "with each item's outcome and requested_by (who asked). Read-only: it never approves.",
      inputSchema: z.object({
        role: approvalRole,
        ...identityArgs,
        hours: z
          .number()
          .int()
          .min(1)
          .max(APPROVAL_CAPS.listHours)
          .default(24)
          .describe("How far back to look, in hours (1 to 168)."),
      }),
      annotations: READ,
    },
    async ({ hours, role, ...lens }) =>
      toToolResult(
        withLinks(
          await run(
            (ctx) => {
              const query = parseRequest(
                ApprovalListQuerySchema,
                asQuery({ since_hours: hours }),
              );
              return approvals.list(ctx, query.since_hours, now());
            },
            { role, hat: identityOf(lens) },
          ),
          publicUrl,
        ),
      ),
  );

  server.registerTool(
    "ack_approval_notice",
    {
      title: "Acknowledge an approval notice",
      description:
        "Marks a decision from approval_notices as seen, so ordinary tool calls stop repeating it. " +
        "Use the same role and identity as the original request. Safe to repeat. " +
        "Use approval_status for item details.",
      inputSchema: z.object({ request_id: IdSchema, ...identityArgs }),
      annotations: WRITE,
    },
    async ({ request_id, ...lens }) =>
      toToolResult(
        await run(
          (ctx) => acknowledgeApprovalNotice(core.db, ctx, request_id, now()),
          { hat: identityOf(lens) },
        ),
      ),
  );
}
