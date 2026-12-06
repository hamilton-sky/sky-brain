// The board's REST routes as the signed-in browser calls them: the session cookie only, and
// every write as JSON (the server refuses other bodies from a browser session).
import type { CommentColor, EntryComment } from "@sky-brain/shared/comments";
import type { Hat } from "@sky-brain/shared/hats";
import type {
  Entry as SharedEntry,
  MemoryType,
} from "@sky-brain/shared/memory";
import type {
  AgentActivity,
  AgentProfile,
  ConnectedApp,
} from "@sky-brain/shared/agents";
import type {
  ApprovalDecideRequest,
  ApprovalRequest as Approval,
} from "@sky-brain/shared/approvals";
import type { Project } from "@sky-brain/shared/projects";
import type { Goal, Task } from "@sky-brain/shared/tasks";
import type { GoalDocument } from "@sky-brain/shared/goal-docs";
import type { PersonSettings } from "@sky-brain/shared/settings";
import type {
  ReceivedWorkspaceInvite,
  WorkspaceInvite,
  WorkspaceMember,
} from "@sky-brain/shared/invites";
export type {
  ReceivedWorkspaceInvite,
  WorkspaceInvite,
  WorkspaceMember,
} from "@sky-brain/shared/invites";

export interface BrainWorkspace {
  id: string;
  name: string;
  role: string;
  identity_ids: string[] | null;
}

export interface Me {
  kind: "human" | "agent";
  email: string;
  user_id: string;
  workspaces: BrainWorkspace[];
  /** A person's own choices (D78); absent for an agent. */
  settings?: PersonSettings;
}

// The wire types are the server's own, from packages/shared (types only, so nothing of zod
// reaches the page): the page reads exactly what the routes send.
export type { Project } from "@sky-brain/shared/projects";
export type { Goal, Task, TaskStatus } from "@sky-brain/shared/tasks";
export type { GoalDocument } from "@sky-brain/shared/goal-docs";
export type { TrustLevel as EntryTrust } from "@sky-brain/shared/memory";
export type { CommentColor, EntryComment } from "@sky-brain/shared/comments";
export type {
  AgentActivity,
  AgentProfile,
  ConnectedApp,
} from "@sky-brain/shared/agents";
export type { Hat } from "@sky-brain/shared/hats";

/** One memory entry with its body (markdown), as `GET /entries/:id` sends it. */
export type Entry = SharedEntry & { body: string };

/** An entry as a list or search sends it: no body. */
export type EntrySummary = Omit<SharedEntry, "body">;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

let activeWorkspaceId: string | undefined;

/** Set before mounting any content that reads or writes the active brain. */
export function setApiWorkspace(workspaceId: string): void {
  activeWorkspaceId = workspaceId;
}

const ACCOUNT_OR_GLOBAL =
  /^\/api\/v1\/(?:me|push|agents\/disconnect)(?:[/?]|$)/;

export async function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  const headers = new Headers();
  if (
    activeWorkspaceId &&
    path.startsWith("/api/v1/") &&
    !ACCOUNT_OR_GLOBAL.test(path)
  ) {
    headers.set("x-sky-brain-workspace", activeWorkspaceId);
  }
  if (method !== "GET") headers.set("content-type", "application/json");
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    // Every write sends a JSON body, DELETE too: the server refuses a cookie write that is not
    // JSON (json_required), and an empty body has no content type at all.
    headers,
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const error = (parsed as { error?: { code?: string; message?: string } })
      ?.error;
    throw new ApiError(
      res.status,
      error?.code ?? "error",
      error?.message ?? `Request failed (${res.status}).`,
    );
  }
  return parsed as T;
}

export interface BookChapter {
  id: string;
  title: string;
  markdown: string;
}

export interface BookPage {
  id: string;
  markdown: string;
  chapters: Omit<BookChapter, "markdown">[];
}

export const api = {
  me: () => request<Me>("GET", "/api/v1/me"),
  receivedInvites: () =>
    request<{ invites: ReceivedWorkspaceInvite[] }>(
      "GET",
      "/api/v1/me/invites",
    ).then((r) => r.invites),
  acceptInvite: (id: string) =>
    request<{ workspace_id: string }>(
      "POST",
      `/api/v1/me/invites/${encodeURIComponent(id)}/accept`,
    ),
  saveSettings: (change: Partial<PersonSettings>) =>
    request<{ settings: PersonSettings }>(
      "PATCH",
      "/api/v1/me/settings",
      change,
    ).then((r) => r.settings),
  members: (workspaceId: string) =>
    request<{ members: WorkspaceMember[] }>(
      "GET",
      `/api/v1/members?workspace_id=${encodeURIComponent(workspaceId)}`,
    ).then((r) => r.members),
  invites: (workspaceId: string) =>
    request<{ invites: WorkspaceInvite[] }>(
      "GET",
      `/api/v1/invites?workspace_id=${encodeURIComponent(workspaceId)}`,
    ).then((r) => r.invites),
  createInvite: (
    workspace_id: string,
    email: string,
    role: "editor" | "viewer",
    identity_ids: string[] | null = null,
  ) =>
    request<{ invite: WorkspaceInvite; email_sent: boolean }>(
      "POST",
      "/api/v1/invites",
      { workspace_id, email, role, identity_ids },
    ),
  sendInviteEmail: (inviteId: string) =>
    request<{ invite: WorkspaceInvite; email_sent: boolean }>(
      "POST",
      `/api/v1/invites/${inviteId}/send-email`,
    ),
  revokeInvite: (inviteId: string) =>
    request<{ invite: WorkspaceInvite; state: "accepted" | "cancelled" }>(
      "POST",
      `/api/v1/invites/${inviteId}/revoke`,
    ),
  projects: () =>
    request<{ projects: Project[] }>("GET", "/api/v1/projects").then(
      (r) => r.projects,
    ),
  createProject: (
    workspace_id: string,
    name: string,
    identity_id: string | null = null,
  ) =>
    request<{ project: Project }>("POST", "/api/v1/projects", {
      workspace_id,
      name,
      identity_id,
    }).then((r) => r.project),
  /** Move a project to an identity, or to none (D80). */
  setProjectIdentity: (projectId: string, identity_id: string | null) =>
    request<{ project: Project }>(
      "POST",
      `/api/v1/projects/${projectId}/identity`,
      { identity_id },
    ).then((r) => r.project),
  /** The brain book (D46): the contents (no id) or one chapter, as markdown. */
  book: (id?: string) =>
    request<BookPage>("GET", id ? `/api/v1/book/${id}` : "/api/v1/book"),
  bookSearchIndex: () =>
    request<{ chapters: BookChapter[] }>(
      "GET",
      "/api/v1/book/search/index",
    ).then((result) => result.chapters),
  renameProject: (projectId: string, name: string) =>
    request<{ project: Project }>(
      "POST",
      `/api/v1/projects/${projectId}/rename`,
      { name },
    ).then((r) => r.project),
  goals: (projectId: string) =>
    request<{ goals: Goal[]; documents: Record<string, GoalDocument[]> }>(
      "GET",
      `/api/v1/goals?project_id=${encodeURIComponent(projectId)}`,
    ),
  goal: (goalId: string) =>
    request<{ goal: Goal; tasks: Task[]; documents: GoalDocument[] }>(
      "GET",
      `/api/v1/goals/${goalId}`,
    ),
  detachDocument: (goalId: string, entryId: string) =>
    request<null>("DELETE", `/api/v1/goals/${goalId}/documents/${entryId}`),
  entry: (entryId: string) =>
    request<{ entry: Entry; comments: EntryComment[] }>(
      "GET",
      `/api/v1/entries/${entryId}`,
    ),
  addComment: (
    entryId: string,
    comment: { body: string; quote?: string; color: CommentColor },
  ) =>
    request<{ comment: EntryComment }>(
      "POST",
      `/api/v1/entries/${entryId}/comments`,
      comment,
    ).then((r) => r.comment),
  resolveComment: (entryId: string, commentId: string, resolved: boolean) =>
    request<{ comment: EntryComment }>(
      "POST",
      `/api/v1/entries/${entryId}/comments/${commentId}/resolve`,
      { resolved },
    ).then((r) => r.comment),
  deleteComment: (entryId: string, commentId: string) =>
    request<null>("DELETE", `/api/v1/entries/${entryId}/comments/${commentId}`),
  reviseEntry: (
    entryId: string,
    change:
      | { title: string; body: string; summary: string }
      | { memory_type: MemoryType | null },
  ) =>
    request<{ entry: Entry }>(
      "POST",
      `/api/v1/entries/${entryId}/versions`,
      change,
    ).then((r) => r.entry),
  approveEntry: (entryId: string) =>
    request<unknown>("POST", `/api/v1/entries/${entryId}/approve`),
  createGoal: (project_id: string, title: string, body: string) =>
    request<{ goal: Goal }>("POST", "/api/v1/goals", {
      project_id,
      title,
      body,
      executor: "single",
    }),
  goalAction: (
    goalId: string,
    action:
      | "approve"
      | "cancel"
      | "release"
      | "archive"
      | "unarchive"
      | "send-to-long-term",
  ) =>
    request<{
      goal: Goal;
      keeper_job?: { queued: boolean; reason?: string };
    }>("POST", `/api/v1/goals/${goalId}/${action}`),
  releaseTaskText: (taskId: string) =>
    request<unknown>("POST", `/api/v1/tasks/${taskId}/release-text`),
  agents: () =>
    request<{ profiles: AgentProfile[]; apps: ConnectedApp[] }>(
      "GET",
      "/api/v1/agents",
    ),
  createAgentProfile: (
    slug: string,
    display_name: string,
    kind: AgentProfile["kind"],
    extra: { template?: string; hat_id?: string } = {},
  ) =>
    request<{ profile: AgentProfile }>("POST", "/api/v1/agents/profiles", {
      slug,
      display_name,
      kind,
      ...extra,
    }),
  setProfileHat: (id: string, hat_id: string | null) =>
    request<unknown>("PATCH", `/api/v1/agents/profiles/${id}`, { hat_id }),
  agentActivity: (id: string) =>
    request<{ activity: AgentActivity }>(
      "GET",
      `/api/v1/agents/profiles/${id}/activity`,
    ).then((r) => r.activity),
  deleteAgentProfile: (id: string) =>
    request<null>("DELETE", `/api/v1/agents/profiles/${id}`),
  disconnectApp: (client_id: string) =>
    request<null>("POST", "/api/v1/agents/disconnect", { client_id }),
  setAppRoles: (client_id: string, profile_ids: string[]) =>
    request<unknown>("POST", "/api/v1/agents/bind", { client_id, profile_ids }),
  hats: (workspaceId?: string) =>
    request<{ hats: Hat[] }>(
      "GET",
      workspaceId
        ? `/api/v1/agents/hats?workspace_id=${encodeURIComponent(workspaceId)}`
        : "/api/v1/agents/hats",
    ).then((r) => r.hats),
  createHat: (slug: string, name: string, description: string) =>
    request<{ hat: Hat }>("POST", "/api/v1/agents/hats", {
      slug,
      name,
      description,
    }),
  deleteHat: (id: string) =>
    request<null>("DELETE", `/api/v1/agents/hats/${id}`),
  bindHat: (client_id: string, hat_id: string | null) =>
    request<unknown>("POST", "/api/v1/agents/hats/bind", { client_id, hat_id }),
  signOut: () =>
    fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
};

export type {
  ApprovalItem,
  ApprovalRequest as Approval,
  ApprovalTarget,
} from "@sky-brain/shared/approvals";

/** The person's choice for one item (the server's own request schema). */
export type ItemDecision = NonNullable<ApprovalDecideRequest["items"]>[number];

export const approvalsApi = {
  pending: () =>
    request<{ approvals: Approval[] }>("GET", "/api/v1/approvals").then(
      (r) => r.approvals,
    ),
  get: (id: string) =>
    request<{ approval: Approval }>("GET", `/api/v1/approvals/${id}`).then(
      (r) => r.approval,
    ),
  /** Approve item by item (`items`), or reject the whole request. */
  decide: (id: string, action: "approve" | "reject", items?: ItemDecision[]) =>
    request<{ approval: Approval }>(
      "POST",
      `/api/v1/approvals/${encodeURIComponent(id)}/${action}`,
      items ? { items } : undefined,
    ).then((r) => r.approval),
};

export const pushApi = {
  key: () =>
    request<{ public_key: string | null }>("GET", "/api/v1/push/key").then(
      (r) => r.public_key,
    ),
  subscribe: (subscription: PushSubscriptionJSON) =>
    request<unknown>("POST", "/api/v1/push/subscribe", subscription),
  unsubscribe: (endpoint: string) =>
    request<unknown>("POST", "/api/v1/push/unsubscribe", { endpoint }),
};

export const entriesApi = {
  /** A layer's newest entries, or those matching `q` (the server's word search). */
  list: (layer: EntrySummary["layer"], q?: string, limit = 50) => {
    const params = new URLSearchParams({ layer, limit: String(limit) });
    if (q) params.set("q", q);
    return request<{ entries: EntrySummary[] }>(
      "GET",
      `/api/v1/entries?${params.toString()}`,
    ).then((r) => r.entries);
  },
};
