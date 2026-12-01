import type { MessageCatalog } from "panel-frame-ui";
import type { MemoryKey } from "../en/index.ts";

export const memory: MessageCatalog<MemoryKey> = {
  "memoryType.label": "Tipo de memoria",
  "memoryType.episodic": "Episódica",
  "memoryType.semantic": "Semántica",
  "memoryType.procedural": "Procedimental",
  "memoryType.unsorted": "Sin clasificar",
  "memoryType.episodicHint": "Qué pasó, cuándo y con quién",
  "memoryType.semanticHint": "Qué es cierto: hechos y decisiones",
  "memoryType.proceduralHint":
    "Cómo hacer las cosas: recetas, reglas, habilidades",
};
