import { describe, expect, it } from "vitest";
import {
  isKeepersProject,
  keeperGoals,
  keeperOf,
  keeperState,
} from "./keepers.ts";
import { goal } from "./testGoal.ts";

describe("Keepers on the Board (D77)", () => {
  it("knows the Keepers project by its slug", () => {
    expect(isKeepersProject({ slug: "keepers" })).toBe(true);
    expect(isKeepersProject({ slug: "hi" })).toBe(false);
  });

  it("finds the Keeper from the standing goal's title", () => {
    expect(keeperOf({ title: "Secretary: triage the Inbox" })).toBe(
      "secretary",
    );
    expect(keeperOf({ title: "Consolidator: the nightly digest" })).toBe(
      "consolidator",
    );
    expect(keeperOf({ title: "Fix the Secretary" })).toBeNull();
  });

  it("takes the newest standing goal per Keeper, preferring one not rejected", () => {
    const oldOn = goal({
      title: "Coach: debrief goals",
      created_at: "2026-11-20T00:00:00Z",
    });
    const newRejected = goal({
      title: "Coach: debrief goals",
      status: "cancelled",
      created_at: "2026-11-25T00:00:00Z",
    });
    const lib = goal({ title: "Librarian: file into Long-term memory" });
    const extra = goal({ title: "Something else" });
    const { standing, other } = keeperGoals([oldOn, newRejected, lib, extra]);
    expect(standing.coach).toBe(oldOn);
    expect(standing.librarian).toBe(lib);
    expect(standing.secretary).toBeUndefined();
    expect(other).toEqual([extra]);
  });

  it("reads the Keeper's state from its mode first, then its goal", () => {
    const on = goal();
    expect(keeperState(on, "auto")).toBe("on");
    expect(keeperState(on, "ask")).toBe("ask");
    expect(keeperState(on, "auto", true)).toBe("paused");
    expect(keeperState(on, "off")).toBe("off");
    expect(keeperState(goal({ status: "cancelled" }), "ask")).toBe("off");
    expect(keeperState(goal({ status: "draft" }), "ask")).toBe("ask");
    expect(keeperState(on, undefined)).toBe("on");
    expect(keeperState(goal({ status: "draft" }), undefined)).toBe("not-on");
    expect(keeperState(undefined, undefined)).toBe("not-on");
  });
});
