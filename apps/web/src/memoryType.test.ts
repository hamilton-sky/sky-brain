import { describe, expect, it } from "vitest";
import { translator } from "./i18n/index.ts";
import { typeHint, typeLabel } from "./memoryType.ts";

describe("memory type labels", () => {
  it("follow the interface language", () => {
    const en = translator("en");
    const he = translator("he");
    expect(typeLabel("episodic", en)).toBe("Episodic");
    expect(typeLabel(null, en)).toBe("Not sorted");
    expect(typeLabel("semantic", he)).toBe("סמנטי");
    expect(typeLabel("procedural", translator("he-IL"))).toBe("פרוצדורלי");
    expect(typeHint("semantic", en)).toBe("What is true: facts and decisions");
  });
});
