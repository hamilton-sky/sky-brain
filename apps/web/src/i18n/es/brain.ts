import type { MessageCatalog } from "panel-frame-ui";
import type { BrainKey } from "../en/index.ts";

export const brain: MessageCatalog<BrainKey> = {
  "chooseBrain.title": "Elige un cerebro",
  "chooseBrain.description":
    "Abre tu cerebro personal o uno compartido al que tengas acceso.",
  "chooseBrain.personal": "Cerebro personal",
  "chooseBrain.shared": "Cerebro compartido",
  "chooseBrain.current": "Abierto ahora",
  "chooseBrain.continuePersonal": "Continuar a mi cerebro",
  "chooseBrain.open": "Abrir cerebro",
  "chooseBrain.invitations": "Invitaciones",
  "chooseBrain.invitedBy": "Invitación de {name}",
  "chooseBrain.acceptOpen": "Aceptar y abrir el cerebro compartido",
  "chooseBrain.invitesError": "No se pudieron cargar las invitaciones.",
  "chooseBrain.retry": "Reintentar",
  "chooseBrain.empty": "Todavía no tienes un cerebro ni una invitación.",
  "chooseBrain.acceptError":
    "No se pudo abrir el cerebro compartido. Inténtalo de nuevo.",
  "chooseBrain.active": "Cerebro activo: {name}. Cambiar de cerebro",
  "chooseBrain.activeWithInvites":
    "Cerebro activo: {name}. Cambiar de cerebro o ver invitaciones",
  "partAbout.core":
    "Quién eres: idiomas, valores, cómo te gusta trabajar. Solo tú escribes aquí, y cada agente lo lee primero.",
  "partAbout.work":
    "Lo que se está haciendo ahora: objetivos, sus tareas y sus documentos. Cuando un objetivo se cierra, lo que vale la pena conservar se convierte en lecciones en la Bandeja de entrada.",
  "partAbout.short":
    "Donde llega lo nuevo, de los agentes y de ti. Los elementos se desvanecen a los 30 días si no los conservas.",
  "partAbout.long":
    "Lo que perdura: decisiones, hechos y lecciones que conservaste. Una nota conservada apunta a su origen.",
  "entryKind.fact": "hecho",
  "entryKind.decision": "decisión",
  "entryKind.hypothesis": "hipótesis",
  "entryKind.observation": "observación",
  "entryKind.external": "externo",
  "brain.title": "Tu cerebro",
  "brain.canvas":
    "Tu cerebro hecho de estrellas, dividido en la Memoria personal en el centro, el Tablero delante, la Bandeja de entrada abajo y la Memoria a largo plazo detrás. Usa las flechas para moverte entre las partes.",
  "brain.focusTitle": "Enfoque: {part}",
  "brain.focusHint":
    "Los Guardianes rodean la parte; cada identidad es un arco con sus Trabajadores. Esc para volver.",
  "brain.splitHint":
    "Haz clic en una parte o usa las flechas. Doble clic para enfocar. Las flechas muestran lo que se mueve ahora; las chispas de color son agentes trabajando.",
  "brain.opening": "Abriendo…",
  "brain.parts": "Partes del cerebro",
  "brain.readingAgents": "Leyendo tus agentes…",
  "brain.count.work": { one: "{n} objetivo", other: "{n} objetivos" },
  "brain.count.short": "{n} nuevos",
  "brain.count.core": "{n} sobre ti",
  "brain.count.long": { one: "{n} nota", other: "{n} notas" },
  "brain.cameFrom": "Vino de {part}",
  "brain.keptIn": "Conservado en {part}",
  "brain.wrote": {
    one: "Escribió 1 aquí, la última {when}",
    other: "Escribió {count} aquí, la última {when}",
  },
  "brain.workingOn": "Trabajando en «{task}»",
  "brain.goalDraft": "objetivo · borrador, te espera",
  "brain.goalDone": {
    one: "objetivo · {done} de 1 tarea hecha",
    other: "objetivo · {done} de {count} tareas hechas",
  },
  "brain.coreAgents":
    "Cada agente conectado lee primero la Memoria personal. Ninguno puede escribirla: solo tú.",
  "brain.noAgents": "Ningún agente ha escrito aquí todavía.",
  "brain.workingHere": "trabajando aquí ahora",
  "brain.pick": "Elige una parte del cerebro",
  "brain.reading": "Leyendo tu cerebro…",
  "brain.intro":
    "Cada parte es una capa de tu memoria. Haz clic en una parte, o en su nombre bajo el cerebro, para ver qué agentes trabajan en ella y qué guarda. Haz clic en un elemento para ir allí.",
  "brain.moving": "En movimiento ahora",
  "brain.zoom": "Acercar esta parte",
  "brain.focus": "Enfocar",
  "brain.waiting": "{count} te esperan",
  "brain.askedYou": "Los agentes te pidieron aprobar esto",
  "brain.review": "Revisar",
  "brain.agentsHere": "Agentes en esta parte",
  "brain.holds": "Qué guarda",
  "brain.search": "Buscar en {part}",
  "brain.noMatch": "Nada en {part} coincide con «{query}».",
  "brain.empty": "{part} está vacío.",
  "brain.open": "Abrir {part}",
  "brain.openBoard": "Abrir el Tablero",
  "brain.sheetDown": "Mostrar el cerebro",
  "brain.sheetUp": "Mostrar más del panel",
  "brain.wholeBrain": "Todo el cerebro",
  "flow.0": "cada agente lo lee primero",
  "flow.1": "contexto para cada tarea",
  "flow.2": "lecciones al terminar una tarea",
  "flow.3": "conservado, o el Consolidador de noche",
  "flow.4": "conservas hechos sobre ti",
  "flowLive.0": {
    one: "leído para 1 tarea",
    other: "leído para {count} tareas",
  },
  "flowLive.1": {
    one: "contexto para 1 tarea",
    other: "contexto para {count} tareas",
  },
  "flowLive.2": { one: "1 lección nueva", other: "{count} lecciones nuevas" },
  "flowLive.3": {
    one: "1 nota te espera",
    other: "{count} notas te esperan",
  },
  "flowLive.4": {
    one: "1 hecho te espera",
    other: "{count} hechos te esperan",
  },
  "focus.keeper": "Guardián",
  "focus.worker": "Trabajador",
  "focus.newestGoals": "Objetivos más recientes",
  "focus.byType": "Qué guarda, por tipo de memoria",
  "focus.nothing": "Aún no hay nada aquí.",
  "focus.keepersHere": "Guardianes de esta parte",
  "focus.coreKeepers":
    "Ninguno: solo tú escribes la Memoria personal, y cada agente la lee primero.",
  "focus.noKeeper":
    "Aún no hay Guardián. Añade uno desde una plantilla en la página Agentes.",
  "focus.workers": "Trabajadores, por identidad",
  "focus.noIdentities":
    "Aún no hay identidades. Crea una en la página Agentes.",
  "focus.coreWorkers":
    "Los Trabajadores leen la Memoria personal pero nunca la escriben.",
  "focus.noWorkers": "No hay Trabajadores en esta identidad.",
  "focus.pickAgent":
    "Haz clic en un Guardián de la órbita interior o en un Trabajador de una identidad para verlo aquí.",
  "focus.keeperOf": "Guardián de {part}, sin identidad",
  "focus.keeperOfBrain": "Guardián del cerebro, sin identidad",
  "focus.workerUnder": "Trabajador en {identity}",
  "focus.workerNone": "Trabajador, aún sin identidad",
  "focus.workingNow": "trabajando ahora",
  "focus.doingNow": "Haciendo ahora",
  "focus.idle": "No tiene ninguna tarea.",
  "focus.proposalsWait": {
    one: "1 de sus propuestas te espera.",
    other: "{count} de sus propuestas te esperan.",
  },
  "focus.instructions": "Instrucciones ({count})",
  "focus.instructionsSkills": "Instrucciones ({count} + {skills} habilidades)",
  "focus.noTemplate":
    "Sin plantilla, así que sin líneas fijas: solo las habilidades que apruebes.",
  "focus.panel": "Panel de enfoque",
  "focus.agents": "Agentes",
  "focus.agent": "Agente",
  "focus.noAgents":
    "Aún no hay agentes. Añade Guardianes y Trabajadores en la página Agentes.",
  "focus.canvas":
    "{part} en primer plano: sus tipos de memoria como cúmulos, sus Guardianes en la órbita interior y los Trabajadores de cada identidad en la exterior. El panel muestra lo mismo.",
  "focus.onlyYou": "Solo tú escribes aquí",
  "focus.noKeeperHere":
    "Aún no hay Guardián aquí: añade uno en la página Agentes",
  "focus.noWorkersHere": "{identity} · sin Trabajadores aquí",
  "focus.tasks": { one: "1 tarea", other: "{count} tareas" },
  "focus.newCount": "{count} nuevos",
  "focus.keptCount": "{count} conservados",
  "focus.lens": "Lente de identidad",
  "focus.allIdentities": "Todas las identidades",
  "layer.coreEmpty":
    "Aquí aparecen los hechos y reglas sobre ti que conservas desde la Bandeja de entrada.",
  "layer.empty": "Aquí aparece lo que guardan tú y los agentes.",
  "layer.noMatch": "Nada coincide con «{query}»",
  "layer.isEmpty": "{part} está vacío",
  "book.title": "Libro",
  "book.description":
    "Cómo se enseña a tus agentes a usar tu cerebro: los mismos capítulos que leen ellos.",
  "book.chapters": "Capítulos",
  "book.search": "Buscar en el libro",
  "book.clearSearch": "Borrar búsqueda",
  "book.results": "Resultados de búsqueda del libro",
  "book.searchLoading": "Cargando capítulos…",
  "book.searchFailed": "No se pudieron cargar los capítulos para la búsqueda.",
  "book.searchRetry": "Reintentar",
  "book.noMatches": "Ningún capítulo coincide con «{query}».",
  "book.matchCount": {
    one: "{count} capítulo encontrado",
    other: "{count} capítulos encontrados",
  },
};
