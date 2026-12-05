// The owner-managed invitations to a workspace.
import { z } from "zod";
import type { Role } from "./enums.ts";
import { IdSchema } from "./scope.ts";

export const InviteListQuerySchema = z.strictObject({
  workspace_id: IdSchema,
});

export const InviteCreateRequestSchema = z.strictObject({
  workspace_id: IdSchema,
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  role: z.enum(["editor", "viewer"]),
});
export type InviteCreateRequest = z.infer<typeof InviteCreateRequestSchema>;

export interface WorkspaceInvite {
  id: string;
  workspace_id: string;
  email: string;
  role: Extract<Role, "editor" | "viewer">;
  created_at: string;
  email_sent_at: string | null;
}
