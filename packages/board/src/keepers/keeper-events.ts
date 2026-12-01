// The Keepers' subscriptions to domain events (D60, D65; SOLID review step 4): a capture may wake
// the Secretary, entries kept in Long-term memory the Librarian, a goal's last done task the Coach
// and the Librarian. A queued job that waits for the person's Approve answers `keeper_asked`,
// which pushes to their phone through `notify` (approvals' web push, passed in by the app).
import { personOf } from "@sky-brain/kernel/actor/keys";
import type {
  DomainEvent,
  DomainEvents,
} from "@sky-brain/kernel/events/domain-events";
import type { Actor } from "@sky-brain/shared/actor";
import { pushAsk, type KeeperNotify } from "./keeper-settings.ts";
import { afterCapture, afterGoalDone, afterKept } from "./keeper-triggers.ts";

/** One `keeper_asked` for each queued job that waits for the person (pushed like before, D65). */
export function askedEvents(
  actor: Actor,
  workspaceId: string,
  results: readonly (object | null)[],
): DomainEvent[] {
  return results
    .filter((r) => r !== null && "asks" in r && r.asks === true)
    .map(() => ({
      type: "keeper_asked" as const,
      workspaceId,
      userId: personOf(actor),
    }));
}

export function subscribeKeepers(
  events: DomainEvents,
  notify?: KeeperNotify,
): DomainEvents {
  events
    .on("entry_captured", async (tx, e, now) =>
      askedEvents(e.actor, e.entry.workspaceId, [
        await afterCapture(tx, e.actor, e.entry, now),
      ]),
    )
    .on("entries_kept", async (tx, e, now) =>
      askedEvents(e.actor, e.workspaceId, [
        await afterKept(tx, e.actor, e.workspaceId, e.memoryIds, now),
      ]),
    )
    .on("task_done", async (tx, e, now) =>
      askedEvents(
        e.actor,
        e.task.workspaceId,
        await afterGoalDone(tx, e.actor, e.task, now),
      ),
    );
  if (notify) {
    events.on("keeper_asked", async (tx, e, now) => {
      await pushAsk(tx, e.workspaceId, e.userId, now, notify);
    });
  }
  return events;
}
