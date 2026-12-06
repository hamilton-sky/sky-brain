import type { BrainWorkspace, Me } from "./api.ts";

const workspaceKey = (userId: string) => `sky-brain.active-workspace.${userId}`;

export function savedBrain(userId: string): string | null {
  try {
    return localStorage.getItem(workspaceKey(userId));
  } catch {
    return null;
  }
}

export function rememberBrain(userId: string, workspaceId: string): void {
  try {
    localStorage.setItem(workspaceKey(userId), workspaceId);
  } catch {
    // Selection still works when a browser denies storage.
  }
}

export function personalBrain(me: Me): BrainWorkspace | undefined {
  return me.workspaces.find((brain) => brain.role === "owner");
}

/** Reuse a valid choice, or open the personal brain when there are no other choices. */
export function initialBrain(
  me: Me,
  savedId: string | null,
  hasInvites: boolean,
): BrainWorkspace | undefined {
  return (
    me.workspaces.find((brain) => brain.id === savedId) ??
    (!hasInvites && me.workspaces.length === 1 ? personalBrain(me) : undefined)
  );
}
