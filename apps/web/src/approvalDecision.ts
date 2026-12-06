// What the person has picked on one approval request (D31, D39, D72), kept apart from the card so
// the Approvals page can send many requests at once with "Approve all".
import type { Approval, ApprovalItem, ItemDecision } from "./api.ts";
import type { MemoryType } from "./memoryType.ts";

export type Action = ItemDecision["action"];

export interface Choices {
  actions: Record<string, Action>;
  targets: Record<string, string>;
  types: Record<string, MemoryType | null>;
}

/** Where an entry goes by default: the agent's suggestion, else where it already is. */
const defaultTarget = (item: ApprovalItem) =>
  item.save_to ?? item.memory_id ?? "";

/** Everything that has not changed starts ticked; a changed item cannot be approved. */
export function initialChoices(approval: Approval): Choices {
  return {
    actions: Object.fromEntries(
      approval.items.map((i) => [
        i.id,
        i.changed || i.conflict ? "skip" : "approve",
      ]),
    ),
    targets: Object.fromEntries(
      approval.items.map((i) => [i.id, defaultTarget(i)]),
    ),
    types: Object.fromEntries(approval.items.map((i) => [i.id, i.memory_type])),
  };
}

export function actionOf(item: ApprovalItem, choices: Choices): Action {
  return item.changed ? "skip" : (choices.actions[item.id] ?? "skip");
}

export function countOf(approval: Approval, c: Choices, a: Action): number {
  return approval.items.filter((i) => actionOf(i, c) === a).length;
}

/** The body of an approve call: one decision per item, with Save to and type where changed. */
export function decisionItems(approval: Approval, c: Choices): ItemDecision[] {
  return approval.items.map((i) => {
    const a = actionOf(i, c);
    const to = c.targets[i.id];
    const type = c.types[i.id] ?? null;
    const entry = a === "approve" && i.kind === "entry";
    return {
      id: i.id,
      action: a,
      ...(entry && to && to !== i.memory_id && !i.retype
        ? { save_to: to }
        : {}),
      ...(entry && type !== i.memory_type ? { memory_type: type } : {}),
    };
  });
}

export interface BulkPlan {
  /** Requests to send, each with its decisions. */
  send: { id: string; items: ItemDecision[] }[];
  approve: number;
  reject: number;
  /** Requests with nothing ticked or marked: they stay waiting. */
  untouched: number;
}

/**
 * "Approve all" across the Approvals page: every waiting request with at least one ticked or
 * rejected item is sent as the person left it. A request with nothing picked is not sent, so it
 * stays waiting; nothing is rejected that the person did not mark.
 */
export function bulkPlan(
  list: Approval[],
  choices: Record<string, Choices | undefined>,
): BulkPlan {
  const plan: BulkPlan = { send: [], approve: 0, reject: 0, untouched: 0 };
  for (const a of list) {
    if (a.status !== "pending") continue;
    const c = choices[a.id] ?? initialChoices(a);
    const approve = countOf(a, c, "approve");
    const reject = countOf(a, c, "reject");
    if (approve + reject === 0) {
      plan.untouched++;
      continue;
    }
    plan.approve += approve;
    plan.reject += reject;
    plan.send.push({ id: a.id, items: decisionItems(a, c) });
  }
  return plan;
}
