import type { MessageCatalog } from "panel-frame-ui";
import type { GuideKey } from "../en/index.ts";

export const guide: MessageCatalog<GuideKey> = {
  "about.title": "Sobre tu cerebro",
  "about.brain":
    "sky-brain guarda lo que te importa en cuatro partes de memoria, como tu propio cerebro. Claude, Codex y tus otros agentes leen de él y proponen qué recordar. Tú decides qué se queda.",
  "about.rings":
    "Cuanto más cerca del centro, más activa está la memoria ahora mismo. Las notas nuevas llegan a la Bandeja de entrada, lo que conservas pasa a tu Memoria a largo plazo y el Tablero trae lo que una tarea necesita. La Memoria personal está en el centro y da forma a todo.",
  "about.canvas":
    "Tu cerebro hecho de estrellas. Dividido, muestra la Memoria personal en el centro, el Tablero delante, la Bandeja de entrada abajo y la Memoria a largo plazo detrás.",
  "about.hide": "Ocultar",
  "about.connections": "Conexiones",
  "about.showParts": "Mostrar sus partes",
  "about.showAs": "Mostrar las partes como",
  "about.cards": "Tarjetas",
  "about.table": "Tabla",
  "about.connect": "Cómo se conectan las partes",
  "about.example": "Ejemplo:",
  "about.inHead": "En tu cabeza: {head}.",
  "about.fact": "Dato",
  "about.kind": "Tipo",
  "about.holds": "Qué guarda",
  "about.exampleRow": "Ejemplo",
  "about.inHeadRow": "En tu cabeza",
  "guide.howMany": "Cuántas",
  "guide.whoWrites": "Quién escribe",
  "guide.fades": "¿Se desvanece?",
  "guide.core.kind": "Memoria central · el centro",
  "guide.core.say":
    "Quién eres, cómo te gusta trabajar y las reglas que tus agentes deben seguir. Pequeña, y se carga en cada tarea.",
  "guide.core.howMany": "Exactamente una por persona",
  "guide.core.whoWrites": "Solo tú",
  "guide.core.fades": "Nunca",
  "guide.core.example":
    "«Prefiere respuestas cortas. Escribe en hebreo e inglés. Nunca hacer push a main sin preguntar.»",
  "guide.core.head": "Tu sentido del yo",
  "guide.core.headText":
    "En lo profundo de la línea media del cerebro, una red lleva la cuenta de quién eres. Forma parte de todo lo que piensas, así que aquí está en el centro e ilumina cada tarea.",
  "guide.work.kind": "Memoria de trabajo · la parte delantera",
  "guide.work.say":
    "Los objetivos y tareas en los que trabajas ahora, más las notas que los agentes comparten mientras las hacen. Como una pizarra en la sala.",
  "guide.work.howMany": "Uno por proyecto",
  "guide.work.whoWrites": "Agentes y personas, por objetivo y tarea",
  "guide.work.fades": "Se vacía cuando el objetivo se cierra",
  "guide.work.example":
    "El objetivo «Lanzar la página de inicio de sesión» con sus tareas, quién tiene cada una y sus notas.",
  "guide.work.head": "La corteza prefrontal",
  "guide.work.headText":
    "Detrás de la frente, la parte delantera del cerebro sostiene lo que haces ahora mismo y te mantiene en la tarea. Cuando la tarea termina, la suelta.",
  "guide.short.kind": "Memoria a corto plazo · en lo profundo",
  "guide.short.say":
    "Notas frescas de hoy y de esta semana. Cualquiera puede dejar cosas aquí; las notas de los agentes llegan como propuestas. El Secretario ordena lo que llega.",
  "guide.short.howMany": "Muchas, una por defecto",
  "guide.short.whoWrites": "Cualquiera; los agentes llegan como propuesta",
  "guide.short.fades": "Sí, salvo que se use o se conserve",
  "guide.short.example": "«Zakai dijo que Nanogres ya tiene pgvector 0.8.1.»",
  "guide.short.head": "El hipocampo",
  "guide.short.headText":
    "Dos pequeñas formas curvadas en lo profundo de cada lado del cerebro reciben las experiencias nuevas y las guardan un tiempo. Después, sobre todo durante el sueño, el cerebro decide qué conservar.",
  "guide.long.kind": "Memoria a largo plazo · el cerebro exterior",
  "guide.long.say":
    "Lo que vale la pena conservar: decisiones, hechos y lecciones, por tipo de memoria (episódica, semántica, procedimental). El Bibliotecario la ordena; la búsqueda la encuentra por palabras y por significado.",
  "guide.long.howMany": "Muchas, una por defecto",
  "guide.long.whoWrites": "Los agentes proponen, tú apruebas",
  "guide.long.fades": "Nunca",
  "guide.long.example":
    "Decisión: «Alojar todo en Vercel, mantener Express.» Con el porqué y quién lo decidió.",
  "guide.long.head": "La corteza",
  "guide.long.headText":
    "Los recuerdos duraderos se reparten por la capa exterior plegada del cerebro, enlazados entre sí. Por eso un recuerdo puede traer otro.",
};
