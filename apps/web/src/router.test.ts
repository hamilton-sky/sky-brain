import { describe, expect, it } from "vitest";
import { parseRoute, resetRouteOnBrainSwitch, routePath } from "./router.ts";

describe("routes", () => {
  it("reads the board, agents and a document page", () => {
    const id = "0b9a6f3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
    expect(parseRoute("/")).toEqual({ page: "board" });
    expect(parseRoute("/agents")).toEqual({ page: "agents" });
    expect(parseRoute("/briefing")).toEqual({ page: "briefing" });
    expect(routePath({ page: "briefing" })).toBe("/briefing");
    expect(parseRoute("/about")).toEqual({ page: "about" });
    expect(routePath({ page: "about" })).toBe("/about");
    expect(parseRoute("/settings")).toEqual({ page: "settings" });
    expect(routePath({ page: "settings" })).toBe("/settings");
    expect(parseRoute("/schedules")).toEqual({ page: "schedules" });
    expect(parseRoute("/keepers")).toEqual({ page: "schedules" });
    const kid = "0b6c1f7e-2f4a-4c1e-9d55-0d5f2f2a9b11";
    expect(parseRoute(`/keepers/${kid}`)).toEqual({
      page: "schedules",
      goal: kid,
    });
    expect(routePath({ page: "schedules", goal: kid })).toBe(`/keepers/${kid}`);
    expect(parseRoute("/book")).toEqual({ page: "book" });
    expect(parseRoute("/book/board")).toEqual({
      page: "book",
      chapter: "board",
    });
    expect(parseRoute("/book/Bad_Id")).toEqual({ page: "board" });
    expect(routePath({ page: "book", chapter: "recipes" })).toBe(
      "/book/recipes",
    );
    expect(routePath({ page: "book" })).toBe("/book");
    expect(parseRoute(`/docs/${id}`)).toEqual({ page: "doc", entryId: id });
    expect(routePath({ page: "doc", entryId: id })).toBe(`/docs/${id}`);
    expect(parseRoute("/approvals")).toEqual({ page: "approvals" });
    expect(parseRoute(`/a/${id}`)).toEqual({ page: "approval", id });
    expect(routePath({ page: "approval", id })).toBe(`/a/${id}`);
    expect(routePath({ page: "agents" })).toBe("/agents");
    expect(routePath({ page: "schedules" })).toBe("/schedules");
    expect(routePath({ page: "board" })).toBe("/");
  });
  it("reads a layer page of the brain", () => {
    expect(parseRoute("/brain/inbox")).toEqual({
      page: "layer",
      layer: "short",
    });
    expect(parseRoute("/brain/about-me/")).toEqual({
      page: "layer",
      layer: "core",
    });
    expect(routePath({ page: "layer", layer: "long" })).toBe(
      "/brain/notebooks",
    );
    expect(parseRoute("/brain/board")).toEqual({ page: "board" });
    expect(parseRoute("/brain/")).toEqual({ page: "board" });
  });
  it("reads a goal opened on the board", () => {
    const id = "6f1c2b9e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";
    expect(parseRoute(`/goals/${id}`)).toEqual({ page: "board", goal: id });
    expect(routePath({ page: "board", goal: id })).toBe(`/goals/${id}`);
    expect(parseRoute("/goals/not-an-id")).toEqual({ page: "board" });
  });
  it("keeps an incoming resource link while switching brains until it opens", () => {
    const id = "6f1c2b9e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";
    for (const prefix of ["a", "docs", "goals", "keepers"]) {
      const route = parseRoute(`/${prefix}/${id}`);
      expect(resetRouteOnBrainSwitch(route, false)).toBe(false);
      expect(resetRouteOnBrainSwitch(route, true)).toBe(true);
    }
    expect(resetRouteOnBrainSwitch(parseRoute("/team"), false)).toBe(true);
  });
  it("sends anything else to the board", () => {
    expect(parseRoute("/docs/not-an-id")).toEqual({ page: "board" });
    expect(parseRoute("/docs/../../api")).toEqual({ page: "board" });
    expect(parseRoute("/a/123")).toEqual({ page: "board" });
  });
});
