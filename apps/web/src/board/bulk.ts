// Approve or reject many goals at once: one request per goal, one after another, so a refusal
// (say a goal changed since you looked) stops only that goal and is reported by name.
import type { Goal } from "../api.ts";
import type { T } from "../i18n/index.ts";

export type BulkAction = "approve" | "cancel";

export interface BulkResult {
  done: number;
  failed: { title: string; error: unknown }[];
}

export async function runBulk(
  goals: Goal[],
  run: (goalId: string) => Promise<unknown>,
): Promise<BulkResult> {
  const result: BulkResult = { done: 0, failed: [] };
  for (const goal of goals) {
    try {
      await run(goal.id);
      result.done += 1;
    } catch (e) {
      result.failed.push({ title: goal.title, error: e });
    }
  }
  return result;
}

/** One line for the person: what happened, and which goals were refused and why. */
export function describeBulk(
  action: BulkAction,
  r: BulkResult,
  t: T,
  errorText: (err: unknown) => string,
): string {
  const approve = action === "approve";
  const head = t(approve ? "bulk.approved" : "bulk.rejected", {
    count: r.done,
  });
  if (r.failed.length === 0) return head;
  const count = r.failed.length;
  const refused = t(approve ? "bulk.notApproved" : "bulk.notRejected", {
    count,
  });
  const why = r.failed.map((f) =>
    t("bulk.why", { title: f.title, message: errorText(f.error) }),
  );
  return [head, refused, ...why].join(" ");
}
