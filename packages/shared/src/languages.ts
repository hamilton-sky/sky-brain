// The interface languages (D78), shared by the web app and the server's own pages. Only the
// interface is translated; what people and agents write stays as written. No zod here: the web
// page imports this file, and zod stays out of its bundle.

/** The languages the pickers offer, in their order; the first is the default. */
export const LANGUAGES = ["en", "he", "ar", "ru", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

/** The cookie (and localStorage key) that holds a person's pick in a browser. */
export const LANGUAGE_COOKIE = "sky-brain-lang";

/** Set while a pick is not on the account yet (made signed out, as on the sign-in page). */
export const LANGUAGE_UNSAVED_KEY = "sky-brain-lang-unsaved";

/** Each language's name in its own script, as the pickers list it. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  he: "עברית",
  ar: "العربية",
  ru: "Русский",
  es: "Español",
};

const RIGHT_TO_LEFT: ReadonlySet<string> = new Set(["he", "ar"]);

export function isLanguage(value: unknown): value is Language {
  return (
    typeof value === "string" &&
    (LANGUAGES as readonly string[]).includes(value)
  );
}

export function dirOf(language: Language): "rtl" | "ltr" {
  return RIGHT_TO_LEFT.has(language) ? "rtl" : "ltr";
}

/** The offered language for one tag: an exact match, else its base (`he-IL` → `he`). */
function offeredFor(tag: string): Language | null {
  const lower = tag.trim().toLowerCase();
  if (isLanguage(lower)) return lower;
  const base = lower.split("-")[0];
  return isLanguage(base) ? base : null;
}

/** The browser's most wanted offered language from an Accept-Language header, by q weight. */
export function matchAcceptLanguage(
  header: string | undefined,
): Language | null {
  if (!header) return null;
  const wanted = header
    .split(",")
    .map((part, order) => {
      const [tag = "", ...params] = part.split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q === undefined ? 1 : Number(q.slice(2));
      return { tag, weight: Number.isFinite(weight) ? weight : 0, order };
    })
    .filter((w) => w.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.order - b.order);
  for (const { tag } of wanted) {
    const hit = offeredFor(tag);
    if (hit) return hit;
  }
  return null;
}

/** The language saved in the request's `sky-brain-lang` cookie, if it is one we offer. */
export function cookieLanguage(header: string | undefined): Language | null {
  if (!header) return null;
  for (const pair of header.split(";")) {
    const at = pair.indexOf("=");
    if (at === -1 || pair.slice(0, at).trim() !== LANGUAGE_COOKIE) continue;
    let value: string;
    try {
      value = decodeURIComponent(pair.slice(at + 1).trim());
    } catch {
      return null;
    }
    return isLanguage(value) ? value : null;
  }
  return null;
}

/** A server page's language: the person's pick (cookie), else the browser's, else English. */
export function pageLanguage(
  cookie: string | undefined,
  acceptLanguage: string | undefined,
): Language {
  return (
    cookieLanguage(cookie) ??
    matchAcceptLanguage(acceptLanguage) ??
    LANGUAGES[0]
  );
}
