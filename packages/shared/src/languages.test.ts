import { describe, expect, it } from "vitest";
import {
  cookieLanguage,
  dirOf,
  isLanguage,
  matchAcceptLanguage,
  pageLanguage,
} from "./languages.ts";

describe("languages", () => {
  it("knows the offered languages and their direction", () => {
    expect(isLanguage("he")).toBe(true);
    expect(isLanguage("xx")).toBe(false);
    expect(isLanguage(7)).toBe(false);
    expect(dirOf("he")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
  });

  it("matches Accept-Language by weight, then by base tag", () => {
    expect(matchAcceptLanguage("he-IL,he;q=0.9,en-US;q=0.8")).toBe("he");
    expect(matchAcceptLanguage("en;q=0.5, he;q=0.9")).toBe("he");
    expect(matchAcceptLanguage("fr-FR, en-GB;q=0.7")).toBe("en");
    expect(matchAcceptLanguage("fr, de")).toBeNull();
    expect(matchAcceptLanguage("he;q=0, en")).toBe("en");
    expect(matchAcceptLanguage(undefined)).toBeNull();
  });

  it("reads the pick from the cookie, ignoring what it does not offer", () => {
    expect(cookieLanguage("a=1; sky-brain-lang=he; b=2")).toBe("he");
    expect(cookieLanguage("sky-brain-lang=xx")).toBeNull();
    expect(cookieLanguage("sky-brain-lang=%E0")).toBeNull();
    expect(cookieLanguage("other-sky-brain-lang=he")).toBeNull();
  });

  it("prefers the pick, then the browser, then English", () => {
    expect(pageLanguage("sky-brain-lang=en", "he-IL")).toBe("en");
    expect(pageLanguage(undefined, "he-IL")).toBe("he");
    expect(pageLanguage("sky-brain-lang=xx", "fr")).toBe("en");
  });
});
