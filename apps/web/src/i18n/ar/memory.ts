import type { MessageCatalog } from "panel-frame-ui";
import type { MemoryKey } from "../en/index.ts";

export const memory: MessageCatalog<MemoryKey> = {
  "memoryType.label": "نوع الذاكرة",
  "memoryType.episodic": "عَرَضية",
  "memoryType.semantic": "دلالية",
  "memoryType.procedural": "إجرائية",
  "memoryType.unsorted": "غير مصنّفة",
  "memoryType.episodicHint": "ما حدث، ومتى، ومع مَن",
  "memoryType.semanticHint": "ما هو صحيح: حقائق وقرارات",
  "memoryType.proceduralHint": "كيف تُنجَز الأمور: وصفات وقواعد ومهارات",
};
