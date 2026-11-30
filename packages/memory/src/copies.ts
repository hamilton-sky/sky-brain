// One item, one result (D75). When a person keeps an Inbox entry in Long-term memory too (D70),
// the copy carries the same title and a ref `entry:<original id>`. Search and the context
// packet show the copy only, so one fact does not take two of the few slots a reader gets, and
// a Keeper does not count one source twice. The original stays stored and readable with `get`.
import type { EntryRow } from "./entries-service.ts";

/** Drops each row whose kept copy (same title, ref `entry:<its id>`) is also in `rows`. */
export function dropCopiedOriginals<T>(
  rows: T[],
  entryOf: (row: T) => EntryRow,
): T[] {
  const copied = new Set<string>();
  for (const row of rows) {
    const e = entryOf(row);
    for (const ref of e.refs) {
      if (ref.startsWith("entry:"))
        copied.add(`${ref.slice(6).toLowerCase()}\u0000${e.title}`);
    }
  }
  if (copied.size === 0) return rows;
  return rows.filter((row) => {
    const e = entryOf(row);
    return !copied.has(`${e.id.toLowerCase()}\u0000${e.title}`);
  });
}
