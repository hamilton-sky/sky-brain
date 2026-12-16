// The Drizzle schema of docs/PLAN.md section 5. After a change, run
// `pnpm --filter @sky-brain/db exec drizzle-kit generate`.
import {
  bigint,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { AUTHOR_KINDS, ROLES } from "@sky-brain/shared/enums";
import { at, createdAt, eventDetails, id } from "./columns.ts";

export const roleEnum = pgEnum("role", ROLES);
export const authorKindEnum = pgEnum("author_kind", AUTHOR_KINDS);

export const workspaces = pgTable("workspaces", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const members = pgTable(
  "members",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: roleEnum("role").notNull(),
    /** Null grants the whole workspace; otherwise access is limited to these identities. */
    identityIds: uuid("identity_ids").array(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] })],
);

export const invites = pgTable(
  "invites",
  {
    id: id(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: roleEnum("role").notNull(),
    /** Null grants the whole workspace; otherwise the invite grants only these identities. */
    identityIds: uuid("identity_ids").array(),
    invitedBy: text("invited_by").notNull(),
    createdAt: createdAt(),
    acceptedAt: at("accepted_at"),
    revokedAt: at("revoked_at"),
    emailSentAt: at("email_sent_at"),
  },
  (t) => [unique().on(t.workspaceId, t.email)],
);

export const projects = pgTable(
  "projects",
  {
    id: id(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    gitRemote: text("git_remote"),
    /**
     * The identity (hat) the project belongs to (D80), or none: Kid 1 belongs to Parent. An agent
     * under another identity does not see the project. No foreign key, like goals.hat_id; a hat
     * is not deleted while a project belongs to it.
     */
    hatId: uuid("hat_id"),
    createdAt: createdAt(),
  },
  (t) => [
    unique().on(t.workspaceId, t.slug),
    unique().on(t.workspaceId, t.gitRemote),
    unique().on(t.id, t.workspaceId),
  ],
);

export const features = pgTable(
  "features",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    archivedAt: at("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [unique().on(t.projectId, t.slug), unique().on(t.id, t.projectId)],
);

/** Append-only: a trigger refuses UPDATE, DELETE and TRUNCATE. No foreign key on workspace_id. */
export const auditLog = pgTable(
  "audit_log",
  {
    seq: bigint("seq", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    workspaceId: uuid("workspace_id").notNull(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    targetId: uuid("target_id"),
    at: at("at").notNull().defaultNow(),
    details: eventDetails(),
  },
  (t) => [index("audit_log_workspace_seq_idx").on(t.workspaceId, t.seq)],
);

export const devices = pgTable("devices", {
  id: id(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  createdAt: createdAt(),
  lastSeenAt: at("last_seen_at"),
  revokedAt: at("revoked_at"),
  /** SHA-256 hex of the device token (`sbd_`); null until the device flow hands it out. */
  secretHash: text("secret_hash").unique(),
});

// Better Auth's tables (login-mcp), so the Db type and drizzle-kit see them.
export * from "./auth-schema.ts";
// Device login and run tokens (cloud-task-board).
export * from "./device-schema.ts";
export * from "./tasks-schema.ts";
// The memory core: memories, entries and their versions.
export * from "./memory-schema.ts";
// Hats: self-aspects that narrow what an agent sees (D30).
export * from "./hats-schema.ts";
// Agent profiles and which app acts as which (D25).
export * from "./agents-schema.ts";
// Approval requests: an agent asks, a person decides on the web (D31).
export * from "./approvals-schema.ts";
// Documents (entries) attached to goals.
export * from "./goal-docs-schema.ts";
export * from "./comments-schema.ts";
// Web push subscriptions per person (D36).
export * from "./push-schema.ts";
export * from "./keepers-schema.ts";
// A person's own interface choices, such as the language (D78).
export * from "./settings-schema.ts";
export * from "./mcp-connection-schema.ts";
// Where a session stopped, for the next one to resume (D83).
export * from "./handoffs-schema.ts";
// How entries relate over time: replaces, contradicts... (D84).
export * from "./relations-schema.ts";
