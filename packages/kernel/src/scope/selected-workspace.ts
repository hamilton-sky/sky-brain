// A browser selection is per HTTP request. An OAuth connection supplies its own
// authorized selection. Neither becomes ambient state for another request.
import { AsyncLocalStorage } from "node:async_hooks";
import { and, eq } from "drizzle-orm";
import { members } from "@sky-brain/db/schema";

const storage = new AsyncLocalStorage<string>();

export function withWorkspace<T>(id: string, callback: () => T): T {
  return storage.run(id, callback);
}

export function selectedWorkspace(): string | undefined {
  return storage.getStore();
}

/** Membership and the active brain must match in the same query. */
export function membershipFor(person: string) {
  const workspace = selectedWorkspace();
  return and(
    eq(members.userId, person),
    workspace ? eq(members.workspaceId, workspace) : undefined,
  )!;
}
