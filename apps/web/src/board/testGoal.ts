// A goal for the board tests, with every field filled in; pass what the test is about.
import type { Goal } from "../api.ts";

export const zero = {
  pending: 0,
  in_progress: 0,
  done: 0,
  failed: 0,
  blocked: 0,
};
let n = 0;
export function goal(over: Partial<Goal> = {}): Goal {
  n += 1;
  return {
    id: `g${n}`,
    workspace_id: "w",
    project_id: "p",
    feature_id: null,
    title: `Goal ${n}`,
    body: "",
    executor: "single",
    status: "approved",
    assignee: null,
    approved_by: null,
    approved_at: null,
    quarantined_because: null,
    archived_at: null,
    identity_id: null,
    author_kind: "agent",
    author: "mcp/claude.ai/po",
    on_behalf_of: "ana",
    counts: { ...zero },
    awaiting_approval: 0,
    created_at: "2026-11-24T08:00:00.000Z",
    updated_at: "2026-11-24T08:00:00.000Z",
    ...over,
  };
}
