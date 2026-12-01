import { describe, expect, it } from "vitest";
import type { Approval, ApprovalItem } from "../api.ts";
import { translator } from "../i18n/index.ts";
import { PARTS, type BrainData, type PartItem } from "./brainData.ts";
import { liveFlows, moving } from "./liveFlows.ts";

const NOW = Date.parse("2026-11-29T12:00:00Z");

const note = (authorKind: "human" | "agent", minAgo: number): PartItem => ({
  id: `n${minAgo}${authorKind}`,
  kind: "entry",
  title: "a note",
  meta: { of: "entry", kind: "fact", trust: "proposed" },
  author: authorKind === "agent" ? "mcp/claude.ai" : "u1",
  authorKind,
  at: new Date(NOW - minAgo * 60_000).toISOString(),
  refs: [],
  type: null,
  size: 1,
});

const item = (over: Partial<ApprovalItem>): ApprovalItem => ({
  kind: "entry",
  id: "e1",
  title: "t",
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
  ...over,
});

const approval = (items: ApprovalItem[], status = "pending"): Approval =>
  ({
    id: "a1",
    status,
    items,
    targets: [
      { id: "inbox", name: "Inbox", layer: "short" },
      { id: "self", name: "About me", layer: "core" },
      { id: "notes", name: "Notes", layer: "long" },
    ],
  }) as Approval;

describe("moving", () => {
  it("is empty when nothing moves", () => {
    const m = moving({ pending: [], tasks: 0, inbox: [], now: NOW });
    expect(m).toEqual({ core: {}, work: {}, short: {}, long: {} });
  });

  it("counts held tasks, fresh agent lessons and notes waiting by target", () => {
    const m = moving({
      pending: [
        approval([
          item({ id: "1" }),
          item({ id: "2", save_to: "notes" }),
          item({ id: "3", save_to: "self" }),
          item({ id: "4", changed: true }),
          item({ id: "5", retype: true }),
          item({ id: "g", kind: "goal" }),
        ]),
        approval([item({ id: "6" })], "approved"),
      ],
      tasks: 2,
      inbox: [note("agent", 5), note("agent", 90), note("human", 1)],
      now: NOW,
    });
    expect(m.core).toEqual({ work: 2 });
    expect(m.long).toEqual({ work: 2 });
    expect(m.work).toEqual({ short: 1 });
    expect(m.short).toEqual({ long: 2, core: 1 });
  });
});

describe("liveFlows", () => {
  it("lists only flows that carry something, in FLOWS order, with counts", () => {
    const data = Object.fromEntries(
      PARTS.map((p) => [p, { out: {} }]),
    ) as unknown as BrainData;
    data.short.out = { long: 3 };
    data.work.out = { short: 1 };
    expect(liveFlows(data, translator("en"))).toEqual([
      { i: 2, count: 1, text: "1 new lesson" },
      { i: 3, count: 3, text: "3 notes wait for you" },
    ]);
  });
});
