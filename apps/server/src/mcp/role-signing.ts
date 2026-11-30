// Signing writes by role (D69). An app the person connected may hold several roles (Secretary and
// Librarian, say). Every write tool then takes an optional `role`, and the write is signed
// `<client agent id>/<slug>` with that profile, so the board, the Inbox and the audit name the
// role that did it. The client part still comes from the verified token (hard rule 2); the role
// is checked against what the person allowed this app on the Agents page, or, for an app with no
// roles set, against the person's own roles. A role is a label and adds no rights (D26): every
// REST check runs unchanged on the signed actor.
import type { AsyncLocalStorage } from "node:async_hooks";
import type { Actor, AgentProfileRef } from "@sky-brain/shared/actor";
import { AgentSlugSchema } from "@sky-brain/shared/agents";
import type { McpServer } from "@modelcontextprotocol/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "@sky-brain/db/client";
import { agentProfiles } from "@sky-brain/db/schema";

/** What route.ts learns from the person's bindings for this app. */
export interface AppSigning {
  /** The app's own signature, `mcp/<host>`, with no role. */
  clientAgentId: string;
  /** The roles the person allowed this app; empty means any of their roles. */
  roles: AgentProfileRef[];
}

export interface RoleRefusal {
  code: "role_not_allowed" | "no_such_role";
  message: string;
}

const names = (roles: AgentProfileRef[]) =>
  roles.map((r) => r.display_name).join(", ");

/**
 * The actor one write is signed as. No slug: the actor as it is (its fixed role, or the app).
 * A slug: that role, if the app may use it.
 */
export async function signAs(
  db: DbOrTx,
  actor: Actor,
  app: AppSigning,
  slug: string | undefined,
): Promise<Actor | RoleRefusal> {
  if (slug === undefined || actor.kind !== "agent") return actor;
  let profile: AgentProfileRef | undefined;
  if (app.roles.length > 0) {
    profile = app.roles.find((r) => r.slug === slug);
    if (!profile) {
      return {
        code: "role_not_allowed",
        message: `This app may sign only as ${names(app.roles)}; the person sets that on the Agents page.`,
      };
    }
  } else {
    // Only a profile of the token's own person (hard rule 4 holds per person for profiles).
    [profile] = await db
      .select({
        id: agentProfiles.id,
        slug: agentProfiles.slug,
        display_name: agentProfiles.displayName,
      })
      .from(agentProfiles)
      .where(
        and(
          eq(agentProfiles.userId, actor.on_behalf_of),
          eq(agentProfiles.slug, slug),
        ),
      )
      .limit(1);
    if (!profile) {
      return {
        code: "no_such_role",
        message: "No role by that name; see whoami's menu.",
      };
    }
  }
  return { ...actor, agent_id: `${app.clientAgentId}/${slug}`, profile };
}

/** The `role` argument every write tool takes. */
const roleArg = AgentSlugSchema.optional().describe(
  "The role doing this write (from whoami's roles, e.g. librarian): it is signed with that role, " +
    "so the person sees which role did it. Use the role you loaded with `role`. Leave out to sign " +
    "as the app's fixed role, or as the app when it has none.",
);

type Handler = (args: Record<string, unknown>, extra: unknown) => unknown;
type ToolConfig = {
  inputSchema?: unknown;
  annotations?: { readOnlyHint?: boolean };
};

/**
 * Makes every later write tool on `server` take `role`, and run its handler signed as that role:
 * the handler's calls read the signer from `signer` (see server.ts).
 */
export function addRoleOnRegister(
  server: McpServer,
  sign: (slug: string | undefined) => Promise<Actor | RoleRefusal>,
  signer: AsyncLocalStorage<Actor>,
): void {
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
    if (
      config.annotations?.readOnlyHint !== false ||
      !(schema instanceof z.ZodObject)
    ) {
      return register(name, config, cb);
    }
    const handler: Handler = async (args, extra) => {
      const { role, ...rest } = args;
      const signed = await sign(role as string | undefined);
      if ("code" in signed) {
        return {
          isError: true,
          content: [{ type: "text", text: JSON.stringify({ error: signed }) }],
        };
      }
      return signer.run(signed, () => cb(rest, extra));
    };
    return register(
      name,
      { ...config, inputSchema: schema.extend({ role: roleArg }) },
      handler,
    );
  };
}
