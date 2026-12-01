import type { MessageCatalog } from "panel-frame-ui";
import type { MemoryKey } from "../en/index.ts";

export const memory: MessageCatalog<MemoryKey> = {
  "memoryType.label": "Тип памяти",
  "memoryType.episodic": "Эпизодическая",
  "memoryType.semantic": "Семантическая",
  "memoryType.procedural": "Процедурная",
  "memoryType.unsorted": "Не разобрано",
  "memoryType.episodicHint": "Что произошло, когда и с кем",
  "memoryType.semanticHint": "Что верно: факты и решения",
  "memoryType.proceduralHint": "Как что-то делать: рецепты, правила, навыки",
};
