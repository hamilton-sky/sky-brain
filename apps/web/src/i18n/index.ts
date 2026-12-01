// The app's words, by language (D78). English is the source and holds every key; every other
// language is typed to match it, so a missing or unknown key fails the typecheck. Only the
// interface is translated: what people and agents write, summaries and embeddings stay as written.
import {
  createMessages,
  useMessages,
  type LanguagePersistence,
  type Translate,
} from "panel-frame-ui";
import { en, type Key } from "./en/index.ts";
import { he } from "./he/index.ts";

export type { Key };
export type T = Translate<Key>;

/** The languages the picker offers, in its order; the first is the default. */
export const LANGUAGES: readonly string[] = ["en", "he"];

/**
 * Where the choice is kept: the key public/lang-init.js reads before paint, and a cookie of the
 * same name so the server's own pages (sign-in, consent) can render in the chosen language.
 */
export const LANGUAGE_PERSISTENCE: LanguagePersistence = {
  type: "localStorage",
  key: "sky-brain-lang",
  cookie: "sky-brain-lang",
};

export const messages = createMessages<Key>({ en, he });

/** `t(key, values)` in the language the person picked. */
export function useT(): T {
  return useMessages(messages);
}

/** Whether `key` is in the catalog, for keys built from server data (codes, slugs). */
export function isKey(key: string): key is Key {
  return Object.hasOwn(en, key);
}

/** `t` for one language, for code and tests outside a component. */
export function translator(language: string): T {
  return (key, values) => messages.translate(language, key, values);
}
