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

/** Bind a connected app to a profile, or (`profile_id: null`) back to the Guest agent. */
export const AgentBindRequestSchema = z.strictObject({
  client_id: z.string().min(1).max(2048),
  profile_id: IdSchema.nullable(),
});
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

/** An app the person allowed on the consent page, and the profile it acts as. */
export interface ConnectedApp {
  client_id: string;
  name: string | null;
  profile_id: string | null;
  /** The hat the app always works under (D42), or null for none. */
  hat_id: string | null;
}
