// Memory types (D53, D54, D56): what happened, what is true, how to do it. Their names and hints
// live in the catalog, so they follow the interface language the person picked (D78).
import type { MemoryType } from "@sky-brain/shared/memory";
import type { T } from "./i18n/index.ts";

export type { MemoryType };
export const MEMORY_TYPE_LIST: MemoryType[] = [
  "episodic",
  "semantic",
  "procedural",
];

export function typeLabel(type: MemoryType | null, t: T): string {
  return t(`memoryType.${type ?? "unsorted"}`);
}

/** One line on what the type holds, for tooltips and the picker. */
export function typeHint(type: MemoryType, t: T): string {
  return t(`memoryType.${type}Hint`);
}
