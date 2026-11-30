// Approve all (D72): every waiting request is sent as the person left its ticks; nothing they
// did not mark is rejected, and a request with nothing picked stays waiting.
import { describe, expect, it } from "vitest";
import type { Approval, ApprovalItem } from "./api.ts";
import {
  bulkPlan,
  decisionItems,
  initialChoices,
  type Choices,
} from "./approvalDecision.ts";

const item = (id: string, extra: Partial<ApprovalItem> = {}): ApprovalItem => ({
  kind: "entry",
  id,
  title: id,
  state: "proposed",
  changed: false,
  memory_id: "inbox",
  save_to: null,
  memory_type: null,
  retype: false,
  file: false,
  archive: false,
  outcome: null,
  saved_as: null,
  ...extra,
});

const request = (id: string, items: ApprovalItem[]): Approval => ({
  id,
  workspace_id: "w",
  status: "pending",
  reason: "r",
  requested_by: "mcp/claude.ai/secretary",
  items,
  targets: [],
  path: `/a/${id}`,
  created_at: "2026-11-30T08:05:00Z",
  expires_at: "2026-11-30T09:05:00Z",
  decided_by: null,
  decided_at: null,
});

describe("initial choices", () => {
  it("tick every item except one that changed since it was asked", () => {
    const a = request("r1", [item("x"), item("y", { changed: true })]);
    expect(initialChoices(a).actions).toEqual({ x: "approve", y: "skip" });
  });
});

describe("decision items", () => {
  it("carry Save to and a new type only for approved entries", () => {
    const a = request("r1", [
      item("x", { save_to: "long" }),
      item("y", { save_to: "long" }),
    ]);
    const c = initialChoices(a);
    c.actions.y = "skip";
    c.types.x = "semantic";
    expect(decisionItems(a, c)).toEqual([
      { id: "x", action: "approve", save_to: "long", memory_type: "semantic" },
      { id: "y", action: "skip" },
    ]);
  });
});

describe("approve all", () => {
  const r1 = request("r1", [item("a"), item("b")]);
  const r2 = request("r2", [item("c")]);
  const r3 = request("r3", [item("d")]);

  it("with nothing touched, sends every request with every item approved", () => {
    const plan = bulkPlan([r1, r2], {});
    expect(plan).toMatchObject({ approve: 3, reject: 0, untouched: 0 });
    expect(plan.send.map((s) => s.id)).toEqual(["r1", "r2"]);
  });

  it("leaves unticked items as they are and never rejects them", () => {
    const c1: Choices = initialChoices(r1);
    c1.actions.b = "skip";
    const plan = bulkPlan([r1], { r1: c1 });
    expect(plan).toMatchObject({ approve: 1, reject: 0 });
    expect(plan.send[0]!.items).toEqual([
      { id: "a", action: "approve" },
      { id: "b", action: "skip" },
    ]);
  });

  it("keeps a request with nothing picked waiting: it is not sent", () => {
    const c3 = initialChoices(r3);
    c3.actions.d = "skip";
    const plan = bulkPlan([r2, r3], { r3: c3 });
    expect(plan.send.map((s) => s.id)).toEqual(["r2"]);
    expect(plan.untouched).toBe(1);
  });

  it("sends a reject only where the person marked it", () => {
    const c2 = initialChoices(r2);
    c2.actions.c = "reject";
    const plan = bulkPlan([r1, r2], { r2: c2 });
    expect(plan).toMatchObject({ approve: 2, reject: 1 });
  });

  it("skips requests already decided on the page", () => {
    const done = { ...r1, status: "approved" as const };
    expect(bulkPlan([done, r2], {}).send.map((s) => s.id)).toEqual(["r2"]);
  });
});
