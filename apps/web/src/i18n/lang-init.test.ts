import { readFileSync } from "node:fs";
import type { Message } from "panel-frame-ui";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  LANGUAGE_PERSISTENCE,
  LANGUAGES,
  messages,
  translator,
} from "./index.ts";
import { en, type Key } from "./en/index.ts";
import { ar } from "./ar/index.ts";
import { es } from "./es/index.ts";
import { he } from "./he/index.ts";
import { ru } from "./ru/index.ts";

const script = readFileSync(
  new URL("../../public/lang-init.js", import.meta.url),
  "utf8",
);

/** Runs public/lang-init.js against a stored choice and the browser's languages. */
function run(stored: string | null, browser: string[]) {
  const html: { lang?: string; dir?: string } = {};
  const storage = {
    getItem: (key: string) =>
      LANGUAGE_PERSISTENCE.type === "localStorage" &&
      key === LANGUAGE_PERSISTENCE.key
        ? stored
        : null,
  };
  runInNewContext(script, {
    document: { documentElement: html, cookie: "" },
    localStorage: storage,
    navigator: { languages: browser, language: browser[0] },
  });
  return html;
}

describe("lang-init.js", () => {
  it("offers the app's languages, read from the app's key", () => {
    const offered = /languages: (\[[^\]]*\])/.exec(script)?.[1];
    expect(JSON.parse(offered ?? "null")).toEqual(LANGUAGES);
    for (const code of LANGUAGES) expect(run(code, []).lang).toBe(code);
  });

  it("sets lang and dir from the saved choice, else the browser, else English", () => {
    expect(run("he", ["en-US"])).toEqual({ lang: "he", dir: "rtl" });
    expect(run("ar", ["en-US"])).toEqual({ lang: "ar", dir: "rtl" });
    expect(run(null, ["ru-RU"])).toEqual({ lang: "ru", dir: "ltr" });
    expect(run(null, ["he-IL", "en"])).toEqual({ lang: "he", dir: "rtl" });
    expect(run("xx", ["fr-FR"])).toEqual({ lang: "en", dir: "ltr" });
  });
});

describe("catalog", () => {
  it("has every key in every language, and no empty text", () => {
    for (const catalog of [en, he, ar, ru, es]) {
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(en).sort());
      for (const text of Object.values(catalog)) {
        expect(
          typeof text === "string" ? text.trim() : text.other,
        ).toBeTruthy();
      }
    }
  });

  it("fills the same {slots} as English in every language", () => {
    const slots = (message: Message) =>
      [
        ...new Set(
          (typeof message === "string" ? [message] : Object.values(message))
            .join(" ")
            .match(/\{\w+\}/g),
        ),
      ].sort();
    for (const catalog of [he, ar, ru, es]) {
      for (const key of Object.keys(en) as Key[]) {
        expect(slots(catalog[key]), key).toEqual(slots(en[key]));
      }
    }
  });

  it("falls back to English for a language it does not have", () => {
    expect(messages.translate("fr", "nav.settings")).toBe("Settings");
    expect(translator("he")("nav.settings")).toBe("הגדרות");
  });
});
