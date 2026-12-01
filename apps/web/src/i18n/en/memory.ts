// Memory types (D53, D56): their names and one line on what each holds.
import type { MessageCatalog } from "panel-frame-ui";

export const memory = {
  "memoryType.label": "Memory type",
  "memoryType.episodic": "Episodic",
  "memoryType.semantic": "Semantic",
  "memoryType.procedural": "Procedural",
  "memoryType.unsorted": "Not sorted",
  "memoryType.episodicHint": "What happened, when and with whom",
  "memoryType.semanticHint": "What is true: facts and decisions",
  "memoryType.proceduralHint": "How to do things: recipes, rules, skills",
} as const satisfies MessageCatalog;
