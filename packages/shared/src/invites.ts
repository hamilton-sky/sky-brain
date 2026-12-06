// Workspace membership and invitation contracts.
import { z } from "zod";
import type { Role } from "./enums.ts";
import { IdSchema } from "./scope.ts";

export const WorkspaceTeamQuerySchema = z.strictObject({
  workspace_id: IdSchema,
});

export const InviteListQuerySchema = WorkspaceTeamQuerySchema;

export const InviteCreateRequestSchema = z.strictObject({
  workspace_id: IdSchema,
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  role: z.enum(["editor", "viewer"]),
  /** Omit or pass null for the whole workspace; an array scopes access to those identities. */
  identity_ids: z
    .array(IdSchema)
    .min(1)
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate identity.")
    .nullable()
    .optional(),
});
export type InviteCreateRequest = z.infer<typeof InviteCreateRequestSchema>;

export interface WorkspaceInvite {
  id: string;
  workspace_id: string;
  email: string;
  role: Extract<Role, "editor" | "viewer">;
  identity_ids: string[] | null;
  created_at: string;
  email_sent_at: string | null;
}

export interface ReceivedWorkspaceInvite extends WorkspaceInvite {
  workspace_name: string;
  inviter_name: string | null;
  identity_names: string[] | null;
}

export interface WorkspaceMember {
  user_id: string;
  name: string | null;
  email: string | null;
  role: Role;
  /** Null grants the whole brain. An empty array represents a scope with no remaining identities. */
  identity_names: string[] | null;
}
