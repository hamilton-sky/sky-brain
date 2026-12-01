import { describe, expect, it } from "vitest";
import { toSlug } from "./identitySlug.ts";

describe("toSlug", () => {
  it("makes a Latin id from a Latin name", () => {
    expect(toSlug("Work & Family!")).toBe("work-family");
  });

  it("makes up an id for a name with no Latin letters", () => {
    expect(toSlug("משפחה", 1_000)).toBe("identity-rs");
    expect(toSlug("Семья", 1_000)).toBe("identity-rs");
  });

  it("gives nothing for an empty name", () => {
    expect(toSlug("   ")).toBe("");
  });
});
