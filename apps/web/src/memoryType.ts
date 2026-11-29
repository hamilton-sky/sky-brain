// Memory types (D53, D54, D56): what happened, what is true, how to do it. Labels follow the
// browser's language: Hebrew (אפיזודי, סמנטי, פרוצדורלי) for Hebrew speakers, English otherwise.
import type { MemoryType } from "@sky-brain/shared/memory";

export type { MemoryType };
export const MEMORY_TYPE_LIST: MemoryType[] = [
  "episodic",
  "semantic",
  "procedural",
];

const LABELS: Record<"en" | "he", Record<MemoryType | "unsorted", string>> = {
  en: {
    episodic: "Episodic",
    semantic: "Semantic",
    procedural: "Procedural",
    unsorted: "Not sorted",
  },
  he: {
    episodic: "אפיזודי",
    semantic: "סמנטי",
    procedural: "פרוצדורלי",
    unsorted: "לא ממוין",
  },
};

/** One line on what each type holds, for tooltips and the picker. */
export const MEMORY_TYPE_HINT: Record<MemoryType, string> = {
  episodic: "What happened, when and with whom",
  semantic: "What is true: facts and decisions",
  procedural: "How to do things: recipes, rules, skills",
};

/** The language labels follow: a stored choice, else the browser's. */
export function labelLanguage(): "en" | "he" {
  try {
    const chosen = localStorage.getItem("sky-brain-lang");
    if (chosen === "he" || chosen === "en") return chosen;
  } catch {
    // Storage may be blocked; fall back to the browser's language.
  }
  const lang = typeof navigator === "undefined" ? "en" : navigator.language;
  return lang.toLowerCase().startsWith("he") ? "he" : "en";
}

export function typeLabel(
  type: MemoryType | null,
  lang: "en" | "he" = labelLanguage(),
): string {
  return LABELS[lang][type ?? "unsorted"];
}
