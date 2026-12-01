// Domain events (SOLID review step 4): what happened in one package, for another to react to,
// without importing it. A write emits an event inside its own transaction; each subscriber runs
// in a savepoint, so a failing reaction never refuses the write that caused it (the write is the
// truth, the reaction a nudge). The app wires the subscribers (apps/server/src/app.ts).
import type { Actor } from "@sky-brain/shared/actor";
import type { DbOrTx } from "@sky-brain/db/client";

export type DomainEvent =
  /** An entry was captured (memory, or a lesson in a task report). */
  | {
      type: "entry_captured";
      actor: Actor;
      entry: { workspaceId: string; layer: string };
    }
  /** The person kept entries in these memories (an approval). */
  | {
      type: "entries_kept";
      actor: Actor;
      workspaceId: string;
      memoryIds: string[];
    }
  /** A task was reported done. */
  | {
      type: "task_done";
      actor: Actor;
      task: { goalId: string; workspaceId: string };
    }
  /** A Keeper asks the person to let it run (D65). */
  | { type: "keeper_asked"; workspaceId: string; userId: string };

export type DomainEventType = DomainEvent["type"];
export type EventOf<T extends DomainEventType> = Extract<
  DomainEvent,
  { type: T }
>;

/** A reaction; it may answer with follow-up events, which are emitted in turn. */
export type EventHandler<T extends DomainEventType> = (
  tx: DbOrTx,
  event: EventOf<T>,
  now: Date,
) => Promise<DomainEvent[] | void>;

export class DomainEvents {
  readonly #handlers = new Map<
    DomainEventType,
    ((
      tx: DbOrTx,
      event: DomainEvent,
      now: Date,
    ) => Promise<DomainEvent[] | void>)[]
  >();

  on<T extends DomainEventType>(type: T, handler: EventHandler<T>): this {
    const list = this.#handlers.get(type) ?? [];
    list.push(
      handler as (
        tx: DbOrTx,
        e: DomainEvent,
        now: Date,
      ) => Promise<DomainEvent[] | void>,
    );
    this.#handlers.set(type, list);
    return this;
  }

  /** Runs every subscriber of `event` in its own savepoint of `tx`; failures are dropped. */
  async emit(tx: DbOrTx, event: DomainEvent, now: Date): Promise<void> {
    for (const handler of this.#handlers.get(event.type) ?? []) {
      let next: DomainEvent[] | void;
      try {
        next = await tx.transaction((sp) => handler(sp, event, now));
      } catch {
        continue;
      }
      for (const follow of next ?? []) await this.emit(tx, follow, now);
    }
  }
}
