// Agent profiles (docs/vision/AGENTS.md, D25 part 1: identity). A person names the roles their
// agents play (po, doer, reviewer...) and binds each connected app to one. The binding lives on
// the server, so an agent never claims a role for itself (hard rule 2).
import { z } from "zod";
import { IdSchema } from "./scope.ts";

// "steward" is stored as is and shown as "Keeper" (D53): Keepers look after the brain itself.
export const AGENT_KINDS = ["worker", "steward"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

/** Short, lowercase, and part of the agent id (`mcp/<client host>/<slug>`). */
export const AgentSlugSchema = z
  .string()
  .regex(
    /^[a-z][a-z0-9-]{0,23}$/,
    "Use 1 to 24 lowercase letters, digits or dashes, starting with a letter.",
  );

export const AgentProfileCreateRequestSchema = z.strictObject({
  slug: AgentSlugSchema,
  display_name: z.string().trim().min(1).max(60),
  kind: z.enum(AGENT_KINDS).default("worker"),
  /** The built-in template it starts from (D57): its instructions come with it. */
  template: AgentSlugSchema.optional(),
  /** A Worker's hat (D57): it appears under that hat. A Keeper has none. */
  hat_id: IdSchema.optional(),
});
export type AgentProfileCreateRequest = z.infer<
  typeof AgentProfileCreateRequestSchema
>;

/** `PATCH /api/v1/agents/profiles/:id`: put a Worker under a hat, or under none (`null`). */
export const AgentProfileUpdateRequestSchema = z.strictObject({
  hat_id: IdSchema.nullable(),
});
export type AgentProfileUpdateRequest = z.infer<
  typeof AgentProfileUpdateRequestSchema
>;

/** How many roles one app may hold (D69). */
export const APP_ROLES_MAX = 20;

/**
 * Bind a connected app to its roles. `profile_ids` (D69): the roles it may sign its writes with,
 * where one is a fixed role and none is back to the Guest agent. `profile_id` is the older form
 * for one role (or `null` for none); a request sends one of the two.
 */
export const AppDisconnectRequestSchema = z.strictObject({
  client_id: z.string().min(1).max(2048),
});

export const AgentBindRequestSchema = z
  .strictObject({
    client_id: z.string().min(1).max(2048),
    profile_id: IdSchema.nullable().optional(),
    profile_ids: z.array(IdSchema).max(APP_ROLES_MAX).optional(),
  })
  .refine(
    (b) => (b.profile_id === undefined) !== (b.profile_ids === undefined),
    {
      message: "Send profile_ids or profile_id, not both.",
    },
  );
export type AgentBindRequest = z.infer<typeof AgentBindRequestSchema>;

export interface AgentProfile {
  id: string;
  slug: string;
  display_name: string;
  kind: AgentKind;
  /** The Worker's hat (D57); null for Keepers and for Workers under no hat. */
  hat_id: string | null;
  /** The built-in template it came from, or null. */
  template: string | null;
  created_at: string;
}

/** What an agent is doing now and what waits for the person (D57), from their own brains. */
export interface AgentActivity {
  doing: { task_id: string; title: string; goal_id: string; since: string }[];
  /** Its proposed entries waiting for the person. */
  waiting: number;
  /** Its approved skills (procedural entries tagged for it). */
  skills: { id: string; title: string; summary: string }[];
  last_at: string | null;
}

/**
 * The identity and agent menu (D55, D57, D64): each identity (stored as a hat) with its Workers,
 * or the Keepers. Agents read these names, so they say identity, not hat.
 */
export interface AgentMenu {
  identities: {
    identity: { id: string; slug: string; name: string };
    workers: { slug: string; display_name: string }[];
  }[];
  keepers: { slug: string; display_name: string }[];
  /** Workers under no identity. */
  no_identity: { slug: string; display_name: string }[];
  /** The bound profile's slug, or null: the agent then proposes one and the person picks. */
  suggested: string | null;
}

/** An app the person allowed on the consent page, and the roles it acts as. */
export interface ConnectedApp {
  client_id: string;
  name: string | null;
  /** Its fixed role: set only when it holds exactly one. */
  profile_id: string | null;
  /** Every role it may sign its writes with (D69); empty for the Guest agent. */
  profile_ids: string[];
  /** The hat the app always works under (D42), or null for none. */
  hat_id: string | null;
}
