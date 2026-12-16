import { describe, expect, it } from "vitest";
import { findingRoute, percent } from "./healthLinks.ts";

const ID = "11111111-2222-4333-8444-555555555555";

describe("findingRoute (D82)", () => {
  it("opens a goal on the Board and an approval on its page", () => {
    expect(findingRoute([`goal:${ID}`])).toEqual({ page: "board", goal: ID });
    expect(findingRoute([`approval:${ID}`])).toEqual({
      page: "approval",
      id: ID,
    });
  });
  it("sends a Keeper finding to the Keepers page", () => {
    expect(findingRoute(["keeper:secretary"])).toEqual({ page: "schedules" });
  });
  it("skips refs with no page or a malformed id", () => {
    expect(findingRoute([`entry:${ID}`, "goal:nope"])).toBeNull();
    expect(findingRoute([`entry:${ID}`, `task:${ID}`, `goal:${ID}`])).toEqual({
      page: "board",
      goal: ID,
    });
  });
});

describe("percent", () => {
  it("rounds, and says nothing without data", () => {
    expect(percent(0.857)).toBe("86%");
    expect(percent(null)).toBeNull();
  });
});
