// What is moving between the parts right now (D66): the brain view draws an arrow only for these.
// Agents holding a Board task read Self-memory and Long-term memory for it, agents write lessons
// into the Inbox, and Inbox notes wait for the person to keep them in Long-term or Self-memory.
// Pure helpers, so they test without the network.
import type { Approval } from "../api.ts";
import type { BrainData, Part, PartItem } from "./brainData.ts";
import { FLOWS } from "./brainOverlay.ts";

/** An agent's Inbox note counts as a fresh lesson for an hour. */
const RECENT_MS = 60 * 60_000;

/** How many things move from one part to another now, by source part then target part. */
export type Moving = Record<Part, Partial<Record<Part, number>>>;

export interface MovingInput {
  pending: Approval[];
  /** Board tasks an agent holds now. */
  tasks: number;
  inbox: PartItem[];
  now: number;
}

export function moving({ pending, tasks, inbox, now }: MovingInput): Moving {
  const out: Moving = { core: {}, work: {}, short: {}, long: {} };
  const add = (from: Part, to: Part, n: number) => {
    if (n > 0) out[from][to] = (out[from][to] ?? 0) + n;
  };
  add("core", "work", tasks);
  add("long", "work", tasks);
  add(
    "work",
    "short",
    inbox.filter(
      (it) => it.authorKind === "agent" && now - Date.parse(it.at) < RECENT_MS,
    ).length,
  );
  for (const a of pending) {
    if (a.status !== "pending") continue;
    for (const i of a.items) {
      if (i.kind === "goal" || i.changed || i.retype) continue;
      const where = i.save_to ?? i.memory_id;
      const layer = a.targets.find((t) => t.id === where)?.layer;
      add("short", layer === "core" ? "core" : "long", 1);
    }
  }
  return out;
}

const many = (n: number, one: string, more: string) =>
  `${n} ${n === 1 ? one : more}`;

/** What a live arrow says, by its flow's place in FLOWS. */
const SAYS: ((n: number) => string)[] = [
  (n) => `read for ${many(n, "task", "tasks")}`,
  (n) => `context for ${many(n, "task", "tasks")}`,
  (n) => `${many(n, "new lesson", "new lessons")}`,
  (n) => `${many(n, "note waits", "notes wait")} for you`,
  (n) => `${many(n, "fact waits", "facts wait")} for you`,
];

export interface LiveFlow {
  /** Its place in FLOWS, so it bends the same way as in the full map. */
  i: number;
  count: number;
  text: string;
}

/** The flows that carry something now, with what each one says. */
export function liveFlows(data: BrainData): LiveFlow[] {
  return FLOWS.flatMap((fl, i) => {
    const count = data[fl.from].out[fl.to] ?? 0;
    return count > 0 ? [{ i, count, text: SAYS[i]!(count) }] : [];
  });
}
