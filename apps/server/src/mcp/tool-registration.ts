import type { CallToolResult, McpServer } from "@modelcontextprotocol/server";

export type ToolHandler = (
  args: Record<string, unknown>,
  extra: unknown,
) => CallToolResult | Promise<CallToolResult>;

type RegisterTool = (
  name: string,
  config: {
    description?: string;
    inputSchema?: unknown;
    annotations?: { readOnlyHint?: boolean };
  },
  handler: ToolHandler,
) => unknown;

/** The decorator receives the previous register function so successive wrappers compose. */
export function decorateToolRegistration(
  server: McpServer,
  decorate: (
    register: RegisterTool,
    ...args: Parameters<RegisterTool>
  ) => unknown,
): void {
  // The SDK infers handler arguments from each schema. Decorators forward those arguments
  // after the SDK has validated them, so this adapter uses a single signature.
  const target = server as unknown as { registerTool: RegisterTool };
  const register = target.registerTool.bind(server);
  target.registerTool = (...args) => decorate(register, ...args);
}
