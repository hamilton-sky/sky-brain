// Who may do what, in one place (CLAUDE.md hard rule 3). Use cases ask the
// policy instead of reading `actor.kind` or a member role themselves, so the list of what only a
// person may do lives here and per-agent permissions (D25) have one home later.
import type { Actor } from "@sky-brain/shared/actor";
import type { Role } from "@sky-brain/shared/enums";
import { HttpError } from "../http/http-error.ts";

/**
 * What only a person may do, never an agent acting for them (hard rule 3, D44): decide, delete,
 * release held text and change the brain's settings. Everything else is an everyday action an
 * agent may do for its person, within that person's role.
 */
export const PERSON_ONLY = {
  approve: "approve a goal, an entry, an approval request or a Keeper job",
  reject: "reject an entry or an approval request, or skip a Keeper job",
  change_goal:
    "cancel, archive, unarchive, release or send a goal to long-term memory",
  assign: "assign a goal to a person",
  release_text: "release task text held in quarantine",
  revise: "revise an entry",
  delete: "delete a comment or remove a document from a goal",
  resolve_comment: "resolve or reopen a comment",
  create_memory: "create a memory",
  settings: "change the Keepers' settings or the time zone",
  preferences:
    "change the person's own interface choices, such as the language",
  push: "turn web push alerts on or off for a device",
  devices: "sign in a device, mint its run tokens or remove it",
  agents: "allow an app, its roles and its identities",
  project_identity: "move a project to another identity or to none",
  invite: "invite someone to a workspace or revoke an invitation",
} as const;

export type PersonOnlyAction = keyof typeof PERSON_ONLY;

type Person = Extract<Actor, { kind: "human" }>;

/** Whether this actor may do a person-only action. */
export function can(actor: Actor, action: PersonOnlyAction): boolean {
  return actor.kind === "human" || !Object.hasOwn(PERSON_ONLY, action);
}

/** The person, or 403 `humans_only` for an agent. */
export function personFor(actor: Actor, action: PersonOnlyAction): Person {
  if (actor.kind !== "human" || !can(actor, action)) {
    throw new HttpError(403, "humans_only", "Only a person can do this.");
  }
  return actor;
}

/** Owners and editors write; viewers read only. */
export function canWrite(role: Role | null | undefined): boolean {
  return role === "owner" || role === "editor";
}

/** 403 `role_cannot_write` unless the role writes. */
export function assertCanWrite(role: Role | null | undefined): void {
  if (!canWrite(role)) {
    throw new HttpError(403, "role_cannot_write", "A viewer cannot write.");
  }
}

/** Writes by an agent start proposed; a person's own writes are approved (hard rule 3). */
export function trustOfWrite(actor: Actor): "proposed" | "approved" {
  return actor.kind === "agent" ? "proposed" : "approved";
}
