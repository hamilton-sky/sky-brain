import { AsyncLocalStorage } from "node:async_hooks";
import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";
import type { Actor } from "@sky-brain/shared/actor";
import { AgentSlugSchema } from "@sky-brain/shared/agents";
import { z } from "zod";
import type { RoleRefusal } from "./role-signing.ts";
import { toToolResult } from "./tool-result.ts";
import { approvalNotices } from "@sky-brain/approvals/approvals/approval-notices";
import type { Db } from "@sky-brain/db/client";

type Handler = (
  args: Record<string, unknown>,
  extra: unknown,
) => CallToolResult | Promise<CallToolResult>;
type ToolConfig = {
  inputSchema?: unknown;
  annotations?: { readOnlyHint?: boolean };
};

const noticeRole = AgentSlugSchema.optional().describe(
  "Receive approval notices for this allowed signing role without changing what this read does.",
);

export function addApprovalNoticesOnRegister(
  server: McpServer,
  db: Db,
  oauthClientId: string,
  current: () => Actor,
  sign: (slug: string) => Promise<Actor | RoleRefusal>,
) {
  const scope = new AsyncLocalStorage<{ actor: Actor }>();
  const register = server.registerTool.bind(server) as (
    name: string,
    config: ToolConfig,
    cb: Handler,
  ) => unknown;
  (server as unknown as { registerTool: typeof register }).registerTool = (
    name,
    config,
    cb,
  ) => {
    const schema = config.inputSchema;
    const acceptsSelector =
      config.annotations?.readOnlyHint === true &&
      (schema === undefined || schema instanceof z.ZodObject);
    const handler: Handler = async (args, extra) => {
      const { notice_role, ...input } = acceptsSelector ? args : {};
      const selected =
        typeof notice_role === "string" ? await sign(notice_role) : undefined;
      if (selected && "code" in selected) {
        return toToolResult({ status: 403, body: { error: selected } });
      }
      const call = { actor: current() };
      const result = await scope.run(call, () =>
        cb(acceptsSelector ? input : args, extra),
      );
      if (result.isError) return result;

      // Use the actor that ran the tool, including its lens. The selector affects delivery only.
      const actor =
        selected?.kind === "agent" && call.actor.kind === "agent"
          ? { ...selected, hat: call.actor.hat }
          : call.actor;
      try {
        const notices = await approvalNotices(db, { actor, oauthClientId });
        if (notices.length === 0) return result;
        return {
          ...result,
          content: [
            ...(result.content ?? []),
            {
              type: "text",
              text: JSON.stringify({ approval_notices: notices }),
            },
          ],
        };
      } catch {
        // Notice delivery is optional and may fail after the tool has already made a write.
        return result;
      }
    };
    return register(
      name,
      acceptsSelector
        ? {
            ...config,
            inputSchema: (schema ?? z.object({})).extend({
              notice_role: noticeRole,
            }),
          }
        : config,
      handler,
    );
  };

  return (actor: Actor) => {
    const call = scope.getStore();
    if (call) call.actor = actor;
  };
}
