// Agent profiles (docs/vision/AGENTS.md, D25 part 1). A profile belongs to one person; a binding
// says which profile an app the person connected may act as. An app may hold several (D69): one
// binding is a fixed role, several are the roles it may sign its writes with. Only people write
// either table.
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { AgentKind } from "@sky-brain/shared/agents";
import { createdAt, id } from "./columns.ts";
import { hats } from "./hats-schema.ts";

export const agentProfiles = pgTable(
  "agent_profiles",
  {
    id: id(),
    /** The person who owns the profile; every query filters on it. */
    userId: text("user_id").notNull(),
    slug: text("slug").notNull(),
    displayName: text("display_name").notNull(),
    kind: text("kind").$type<AgentKind>().notNull(),
    /**
     * A Worker's hat (D57): it appears under that hat. Checked against the person's own brains
     * on write; a deleted hat leaves the Worker under none.
     */
    hatId: uuid("hat_id").references(() => hats.id, { onDelete: "set null" }),
    /** The built-in template (packages/shared/src/agent-templates.ts) it came from. */
    template: text("template"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("agent_profiles_user_slug_unique").on(t.userId, t.slug),
    // The composite target of agent_bindings' foreign key.
    unique("agent_profiles_id_user_unique").on(t.id, t.userId),
    check("agent_profiles_kind", sql`${t.kind} in ('worker', 'steward')`),
    // Keepers work under every hat (D54): never bound to one.
    check(
      "agent_profiles_keeper_no_hat",
      sql`${t.kind} <> 'steward' or ${t.hatId} is null`,
    ),
  ],
);

export const agentBindings = pgTable(
  "agent_bindings",
  {
    userId: text("user_id").notNull(),
    /** The OAuth client id (`azp` of the access token): a CIMD URL for MCP clients. */
    clientId: text("client_id").notNull(),
    profileId: uuid("profile_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.clientId, t.profileId] }),
    // A binding can only point at a profile of the same person; deleting it unbinds.
    foreignKey({
      name: "agent_bindings_profile_of_user_fk",
      columns: [t.profileId, t.userId],
      foreignColumns: [agentProfiles.id, agentProfiles.userId],
    }).onDelete("cascade"),
  ],
);
