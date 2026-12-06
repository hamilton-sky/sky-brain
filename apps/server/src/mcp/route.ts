// /mcp: MCP over streamable HTTP behind the bearer check (spec.md Design). requireMcpAuth checks
// the JWT's signature against our JWKS, its issuer, audience and expiry, reads it only from the
// Authorization header (hard rule 5), and answers anything else with 401 and the RFC 9728
// challenge. createApp mounts this before the /api 404 and the web catch-all.
import type { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "better-auth/node";
import type express from "express";
import type { Auth } from "../auth/auth.ts";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import type { Push } from "@sky-brain/approvals/push/push";
import { personOf } from "@sky-brain/kernel/actor/keys";
import { boundHat, withHat } from "@sky-brain/board/agents/hats";
import { mcpConnectionGeneration } from "@sky-brain/board/agents/connected-apps";
import { ownedHat } from "@sky-brain/board/agents/agent-roster";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { appRoles, withProfile } from "@sky-brain/board/agents/profiles";
import { withWorkspace } from "@sky-brain/kernel/scope/selected-workspace";
import {
  MCP_GENERATION_CLAIM,
  MCP_WORKSPACE_CLAIM,
  resolveMcpWorkspace,
} from "../auth/mcp-workspace.ts";
import { actorFromMcpClaims } from "./actor.ts";
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import { mcpServerFactory } from "./server.ts";

export interface McpRouteOptions {
  auth: Auth;
  db: Db;
  /** The clock board tools use. Default: `() => new Date()`. */
  now?: () => Date;
  /** The board-write limiter the REST routes share. */
  limiter?: RateLimiter;
  publicUrl: string;
  push?: Push;
  semantic?: Semantic;
  /** The app's domain events (the Keepers subscribe, D60). */
  events?: DomainEvents;
}

export function mountMcp(app: express.Express, o: McpRouteOptions): void {
  const resource = `${o.publicUrl}/mcp`;
  // Default legacy: "stateless", so 2025-era clients are served too (spec.md Decisions).
  const mcp = createMcpHandler(
    mcpServerFactory(o.db, {
      ...(o.now ? { now: o.now } : {}),
      ...(o.limiter ? { limiter: o.limiter } : {}),
      publicUrl: o.publicUrl,
      ...(o.push ? { push: o.push } : {}),
      ...(o.events ? { events: o.events } : {}),
      ...(o.semantic ? { semantic: o.semantic } : {}),
    }),
  );
  const unauthorized = () =>
    new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        error: { code: -32000, message: "invalid token" },
        id: null,
      }),
      {
        status: 401,
        headers: {
          "content-type": "application/json",
          "www-authenticate": `Bearer resource_metadata="${o.publicUrl}/.well-known/oauth-protected-resource/mcp"`,
        },
      },
    );
  const forbidden = (message: string) =>
    Response.json(
      { jsonrpc: "2.0", error: { code: -32000, message }, id: null },
      { status: 403 },
    );
  const handler = requireMcpAuth(
    o.auth,
    async (request, claims) => {
      const client = await actorFromMcpClaims(o.db, claims);
      if (!client) return unauthorized();
      const person = personOf(client);
      const azp = claims.azp as string;
      if (
        (await mcpConnectionGeneration(o.db, person, azp)) !==
        claims[MCP_GENERATION_CLAIM]
      ) {
        return unauthorized();
      }
      const workspaceId = await resolveMcpWorkspace(
        o.db,
        person,
        claims[MCP_WORKSPACE_CLAIM],
      );
      if (!workspaceId) return unauthorized();
      return withWorkspace(workspaceId, async () => {
        // The role and the hat come from the person's own bindings on the server, never from
        // the client (hard rule 2).
        // One role is a fixed role; several are the roles its writes may be signed with (D69).
        let roles;
        try {
          roles = await appRoles(o.db, person, azp);
        } catch (error) {
          if (error instanceof HttpError && error.status === 403) {
            return forbidden(error.message);
          }
          throw error;
        }
        const identity = await boundHat(o.db, person, azp);
        if (identity && !(await ownedHat(o.db, person, identity.id))) {
          return forbidden(
            "This app's bound identity is unavailable in this brain.",
          );
        }
        const actor = withHat(
          withProfile(client, roles.length === 1 ? roles[0] : undefined),
          identity,
        );
        const app =
          client.kind === "agent"
            ? { clientAgentId: client.agent_id, roles }
            : undefined;
        const scope = typeof claims.scope === "string" ? claims.scope : "";
        // Never the raw token: tools get the actor, the client and the scopes only.
        return mcp.fetch(request, {
          authInfo: {
            token: "",
            clientId: claims.azp as string,
            scopes: scope.split(" ").filter(Boolean),
            extra: { actor, app },
          },
        });
      });
    },
    { resource, issuer: `${o.publicUrl}/api/auth` },
  );
  app.all("/mcp", toNodeHandler(handler));
}
