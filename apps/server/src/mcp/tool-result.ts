// What every MCP tool answers: a use case's HTTP-shaped answer as a tool result, and the
// read/write annotations.
import type { BoardResponse } from "./core.ts";

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

/** A 2xx answer as the tool's result; anything else as a tool error carrying the API error. */
export function toToolResult(res: BoardResponse): ToolResult {
  const ok = res.status >= 200 && res.status < 300;
  const body =
    res.body !== null && typeof res.body === "object"
      ? (res.body as Record<string, unknown>)
      : {};
  if (ok) {
    return {
      content: [{ type: "text", text: JSON.stringify(body) }],
      structuredContent: body,
    };
  }
  const payload = { status: res.status, ...body };
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    isError: true,
  };
}

export const READ = { readOnlyHint: true, openWorldHint: false } as const;
export const WRITE = { readOnlyHint: false, openWorldHint: false } as const;

/** A 400 invalid_request tool error. */
export function missing(message: string): ToolResult {
  return toToolResult({
    status: 400,
    body: { error: { code: "invalid_request", message } },
  });
}
