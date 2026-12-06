import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { getOAuthProviderState } from "@better-auth/oauth-provider";
import { mcpConnectionGeneration } from "@sky-brain/board/agents/connected-apps";
import { APIError } from "better-auth/api";
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@sky-brain/db/client";
import { members, workspaces } from "@sky-brain/db/schema";
import { IdSchema } from "@sky-brain/shared/scope";

const workspaceChoice = new AsyncLocalStorage<{ selected: string | null }>();
export const MCP_GENERATION_CLAIM = "connection_generation";
export const MCP_WORKSPACE_CLAIM = "workspace_id";

/** Read the choice only on the browser's signed OAuth consent submission. */
export function withMcpConsentChoice(
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return (request) => {
    const path = new URL(request.url).pathname.replace(/\/+$/, "");
    return request.method === "POST" && path === "/api/auth/oauth2/consent"
      ? workspaceChoice.run(
          { selected: request.headers.get("x-sky-brain-consent-workspace") },
          () => handler(request),
        )
      : handler(request);
  };
}

export function mcpWorkspaceChoices(db: Db, userId: string) {
  return db
    .select({ id: workspaces.id, name: workspaces.name })
    .from(members)
    .innerJoin(workspaces, eq(members.workspaceId, workspaces.id))
    .where(eq(members.userId, userId))
    .orderBy(asc(workspaces.createdAt), asc(workspaces.id));
}

/** A bound grant always names a current membership. Old grants can only use a sole membership. */
export async function resolveMcpWorkspace(
  db: Db,
  userId: string,
  reference: unknown,
): Promise<string | undefined> {
  if (reference === undefined) {
    const rows = await mcpWorkspaceChoices(db, userId).limit(2);
    return rows.length === 1 ? rows[0]?.id : undefined;
  }
  const parsed = IdSchema.safeParse(reference);
  if (!parsed.success) return undefined;
  const [membership] = await db
    .select({ id: members.workspaceId })
    .from(members)
    .where(
      and(eq(members.userId, userId), eq(members.workspaceId, parsed.data)),
    )
    .limit(1);
  return membership?.id;
}

export async function mcpConsentReference(
  db: Db,
  userId: string,
): Promise<string> {
  const choice = workspaceChoice.getStore();
  const workspace = await resolveMcpWorkspace(
    db,
    userId,
    choice?.selected ?? undefined,
  );
  if (workspace) {
    const state = await getOAuthProviderState();
    const clientId = new URLSearchParams(state?.query).get("client_id");
    if (clientId) {
      const generation = await mcpConnectionGeneration(db, userId, clientId);
      if (generation) return `${workspace}:${generation}`;
    }
    return workspace;
  }
  if (choice) {
    throw new APIError("BAD_REQUEST", {
      error: "invalid_request",
      code: "workspace_unavailable",
      error_description: "Choose a brain you belong to before connecting.",
    });
  }
  // This reference has no stored consent, so multi-brain authorization prompts for a choice.
  return `choose-brain:${randomUUID()}`;
}

export async function checkMcpGrant(
  db: Db,
  userId: string,
  clientId: string,
  generation: unknown,
  endpoint: "token" | "userinfo",
) {
  if ((await mcpConnectionGeneration(db, userId, clientId)) === generation)
    return;
  throw new APIError(endpoint === "token" ? "BAD_REQUEST" : "UNAUTHORIZED", {
    error: endpoint === "token" ? "invalid_grant" : "invalid_token",
    error_description: "Reconnect to authorize this app.",
  });
}

export function mcpGrantGeneration(referenceId: string | undefined) {
  return referenceId?.split(":")[1];
}

export async function mcpWorkspaceClaims(
  db: Db,
  userId: string | undefined,
  clientId: string,
  referenceId: string | undefined,
): Promise<Record<string, string>> {
  if (!userId) return {};
  const reference = referenceId?.split(":")[0];
  const generation = mcpGrantGeneration(referenceId);
  await checkMcpGrant(db, userId, clientId, generation, "token");
  const workspaceId = await resolveMcpWorkspace(db, userId, reference);
  if (!workspaceId) {
    throw new APIError("BAD_REQUEST", {
      error: "invalid_grant",
      error_description: "Reconnect and choose a brain you belong to.",
    });
  }
  return {
    [MCP_WORKSPACE_CLAIM]: workspaceId,
    ...(generation ? { [MCP_GENERATION_CLAIM]: generation } : {}),
  };
}
