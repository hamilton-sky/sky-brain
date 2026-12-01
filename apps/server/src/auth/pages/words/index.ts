// The server pages' words by language (D78), and the helpers that put them into HTML. Every
// offered language needs its words here: the Record type fails the typecheck otherwise.
import { dirOf, type Language } from "@sky-brain/shared/languages";
import { en, type PageWords } from "./en.ts";
import { ar } from "./ar.ts";
import { es } from "./es.ts";
import { he } from "./he.ts";
import { ru } from "./ru.ts";

export const WORDS: Record<Language, PageWords> = { en, he, ar, ru, es };

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text made safe for HTML content and quoted attributes. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

/** A page's words in one language, escaped, with `{slot}` filled from `values` (also escaped). */
export function pageWords(language: Language) {
  const words = WORDS[language];
  const w = (key: keyof PageWords, values: Record<string, string> = {}) =>
    esc(words[key]).replace(/\{(\w+)\}/g, (slot, name: string) =>
      values[name] === undefined ? slot : esc(values[name]),
    );
  /** `<html>`'s lang and dir attributes. */
  const htmlAttrs = `lang="${language}" dir="${dirOf(language)}"`;
  return { w, htmlAttrs };
}
