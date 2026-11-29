import { afterEach, describe, expect, it, vi } from "vitest";
import { labelLanguage, typeLabel } from "./memoryType.ts";

afterEach(() => vi.unstubAllGlobals());

describe("memory type labels", () => {
  it("are English by default and Hebrew for Hebrew speakers", () => {
    expect(typeLabel("episodic", "en")).toBe("Episodic");
    expect(typeLabel(null, "en")).toBe("Not sorted");
    expect(typeLabel("semantic", "he")).toBe("סמנטי");
    expect(typeLabel("procedural", "he")).toBe("פרוצדורלי");
  });

  it("follow the browser's language", () => {
    vi.stubGlobal("navigator", { language: "he-IL" });
    expect(labelLanguage()).toBe("he");
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(labelLanguage()).toBe("en");
  });
});
