import { describe, expect, it } from "vitest";
import { onOpen } from "./accountLanguage.ts";

describe("the language on the account (D78)", () => {
  it("sends a pick made while signed out, even over the account's", () => {
    expect(onOpen("en", "he", true)).toBe("send");
    expect(onOpen(null, "he", true)).toBe("send");
  });

  it("otherwise takes the account's language, or keeps the browser's", () => {
    expect(onOpen("he", "en", false)).toBe("take");
    expect(onOpen("he", "he", false)).toBe("keep");
    expect(onOpen(null, "en", false)).toBe("keep");
  });
});
