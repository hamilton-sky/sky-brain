import type { McpServer } from "@modelcontextprotocol/server";
import type { Db } from "@sky-brain/db/client";
import type { Actor } from "@sky-brain/shared/actor";
import { expect, it, vi } from "vitest";
import { roleCard } from "@sky-brain/board/agents/agent-roster";
import { registerRoleTool } from "./role-tool.ts";

vi.mock("@sky-brain/board/agents/agent-roster", () => ({
  roleCard: vi.fn(),
}));

it("uses the authenticated actor when loading a role card", async () => {
  const actor: Actor = {
    kind: "agent",
    agent_id: "mcp/test",
    on_behalf_of: "person",
    hat: { id: "identity", slug: "work", name: "Work" },
  };
  const db = {} as Db;
  const registerTool =
    vi.fn<
      (
        name: string,
        config: unknown,
        handler: (input: { slug: string }) => unknown,
      ) => void
    >();
  registerRoleTool({ registerTool } as unknown as McpServer, db, actor, {
    clientAgentId: actor.agent_id,
    roles: [],
  });
  const [, , load] = registerTool.mock.calls[0]!;
  await load({ slug: "builder" });
  expect(roleCard).toHaveBeenCalledWith(db, actor, "builder");
});
