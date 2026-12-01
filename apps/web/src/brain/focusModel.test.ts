import { describe, expect, it } from "vitest";
import type { AgentProfile, Hat } from "../api.ts";
import { translator } from "../i18n/index.ts";
import type { PartData, PartItem } from "./brainData.ts";
import {
  clustersOf,
  focusAgents,
  hatArcs,
  initials,
  isLive,
  keepersOf,
} from "./focusModel.ts";

const item = (over: Partial<PartItem>): PartItem => ({
  id: "e",
  kind: "entry",
  title: "t",
  meta: { of: "entry", kind: "fact", trust: "proposed" },
  author: "alice",
  authorKind: "human",
  at: "2026-11-29T00:00:00Z",
  refs: [],
  type: null,
  size: 1,
  ...over,
});
const part = (p: PartData["part"], items: PartItem[]): PartData => ({
  part: p,
  count: items.length,
  more: false,
  waiting: 0,
  items,
  agents: [],
  out: {},
});
const profile = (over: Partial<AgentProfile>): AgentProfile => ({
  id: over.slug ?? "x",
  slug: "x",
  display_name: "X",
  kind: "worker",
  hat_id: null,
  template: null,
  created_at: "2026-11-29T00:00:00Z",
  ...over,
});
const hat: Hat = {
  id: "h1",
  slug: "developer",
  name: "Developer",
  description: "",
  color: null,
  created_at: "2026-11-29T00:00:00Z",
};

describe("focus clusters", () => {
  it("count each memory type, and add Not sorted only when something is", () => {
    const sorted = clustersOf(
      part("long", [item({ type: "episodic" }), item({ type: "semantic" })]),
      translator("en"),
    );
    expect(sorted.clusters.map((c) => [c.key, c.count])).toEqual([
      ["episodic", 1],
      ["semantic", 1],
      ["procedural", 0],
    ]);
    const some = clustersOf(
      part("short", [item({}), item({ type: "procedural" })]),
      translator("he"),
    );
    expect(some.clusters.at(-1)).toMatchObject({
      key: "unsorted",
      count: 1,
      label: "לא ממוין",
    });
    expect(some.stars).toEqual([{ cluster: 3 }, { cluster: 2 }]);
  });

  it("on the Board are the three newest goals, one star per task", () => {
    const goals = [4, 2, 1, 9].map((n, i) =>
      item({ id: `g${i}`, kind: "goal", title: `Goal ${i}`, size: n }),
    );
    const { clusters, stars } = clustersOf(part("work", goals));
    expect(clusters.map((c) => c.count)).toEqual([4, 2, 1]);
    expect(stars).toHaveLength(7);
  });
});

describe("focus agents", () => {
  const agents = focusAgents(
    [
      profile({
        slug: "librarian",
        display_name: "Librarian",
        kind: "steward",
        template: "librarian",
      }),
      profile({
        slug: "secretary",
        display_name: "Secretary",
        kind: "steward",
        template: "secretary",
      }),
      profile({
        slug: "builder",
        display_name: "Builder",
        template: "builder",
        hat_id: "h1",
      }),
      profile({ slug: "loose", display_name: "Loose one" }),
    ],
    {
      builder: {
        doing: [
          {
            task_id: "t",
            title: "Build",
            goal_id: "g",
            since: "2026-11-29T00:00:00Z",
          },
        ],
        waiting: 0,
        skills: [],
        last_at: null,
      },
    },
  );

  it("put each Keeper on its own part, and none on Self-memory", () => {
    expect(keepersOf("long", agents).map((a) => a.slug)).toEqual(["librarian"]);
    expect(keepersOf("short", agents).map((a) => a.slug)).toEqual([
      "secretary",
    ]);
    expect(keepersOf("core", agents)).toEqual([]);
  });

  it("put Workers on their hat's arc, with none on Self-memory", () => {
    const [arc] = hatArcs("work", [hat], agents);
    expect(arc!.workers.map((a) => a.slug)).toEqual(["builder"]);
    expect(arc!.hue).toMatch(/^#/);
    expect(hatArcs("core", [hat], agents)[0]!.workers).toEqual([]);
  });

  it("know who is working now, and their initials", () => {
    expect(agents.filter(isLive).map((a) => a.slug)).toEqual(["builder"]);
    expect(initials("Loose one")).toBe("LO");
    expect(initials("Builder")).toBe("BU");
    expect(agents[2]!.instructions.length).toBeGreaterThan(0);
  });
});
