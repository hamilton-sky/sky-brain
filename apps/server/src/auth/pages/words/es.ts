// The sign-in and consent pages in Spanish (D78), addressing the person as tú. Needs a native
// review.
import type { PageWords } from "./en.ts";

export const es: PageWords = {
  signInTitle: "Iniciar sesión - sky-brain",
  consentTitle: "Permitir acceso - sky-brain",
  nav: "Principal",
  navSignIn: "Iniciar sesión",
  brainLabel:
    "Un cerebro giratorio hecho de estrellas, coloreado por capa de memoria: la Memoria personal en el centro, el Tablero delante, la Bandeja de entrada en lo profundo y la Memoria a largo plazo en el resto",
  partsLabel: "Partes del cerebro",
  core: "Memoria personal",
  work: "Tablero",
  short: "Bandeja de entrada",
  long: "Memoria a largo plazo",
  heroTitle: "Un cerebro para ti y para cada IA con la que trabajas",
  heroLede:
    "sky-brain guarda lo que te importa en cuatro partes de memoria, como tu propio cerebro. Claude, Codex y tus otros agentes leen de él y proponen qué recordar. Tú decides qué se queda.",
  signInWith: "Iniciar sesión con Perminister",
  seeHow: "Cómo funciona",
  signInFailed: "No se pudo iniciar la sesión. Inténtalo de nuevo.",
  freeToJoin:
    "Unirse es gratis con una cuenta de Perminister. Tu cerebro es privado.",
  noAccess: "Sin acceso",
  noAccessText:
    "Esta cuenta no tiene acceso a sky-brain. Verifica tu correo en Perminister e inténtalo de nuevo.",
  tryAnother: "Probar con otra cuenta",
  layersEyebrow: "Cuatro partes, como tu propio cerebro",
  layersTitle: "Una memoria que funciona como la tuya",
  layersText:
    "Como una persona, sky-brain guarda un pequeño núcleo que no cambia, un escritorio para el trabajo de hoy, una bandeja de notas frescas y una memoria a largo plazo de lo que vale la pena conservar. Pasa el puntero por un anillo para iluminar su parte del cerebro arriba, y haz clic para leer sobre ella.",
  ringsLabel:
    "Las cuatro capas de memoria como anillos: la Memoria personal en el centro, luego el Tablero, la Bandeja de entrada y la Memoria a largo plazo",
  ringCore: "núcleo",
  ringWork: "trabajo",
  ringShort: "corto plazo",
  ringLong: "largo plazo",
  ringCoreLabel: "Memoria personal, memoria central",
  ringWorkLabel: "Tablero, memoria de trabajo",
  ringShortLabel: "Bandeja de entrada, memoria a corto plazo",
  ringsNote:
    "Cuanto más cerca del centro, más activa está la memoria ahora mismo. Las notas nuevas llegan a la Bandeja de entrada, lo que conservas pasa a tu Memoria a largo plazo y el Tablero trae lo que una tarea necesita. La Memoria personal está en el centro y da forma a todo.",
  howMany: "Cuántas",
  whoWrites: "Quién escribe",
  fades: "¿Se desvanece?",
  example: "Ejemplo:",
  inHead: "En tu cabeza",
  backToLayers: "Volver a las capas",
  coreKind: "Memoria central · el centro",
  coreSay:
    "Quién eres, cómo te gusta trabajar y las reglas que tus agentes deben seguir. Pequeña, y se carga en cada tarea.",
  coreHowMany: "Exactamente una por persona",
  coreWho: "Solo tú",
  coreFades: "Nunca",
  coreExample:
    "«Prefiere respuestas cortas. Escribe en hebreo e inglés. Nunca hacer push a main sin preguntar.»",
  coreHead: "Tu sentido del yo",
  coreHeadText:
    "En lo profundo de la línea media del cerebro, una red lleva la cuenta de quién eres. Forma parte de todo lo que piensas, así que aquí está en el centro e ilumina cada tarea.",
  workKind: "Memoria de trabajo · la parte delantera",
  workSay:
    "Los objetivos y tareas en los que trabajas ahora, más las notas que los agentes comparten mientras las hacen. Como una pizarra en la sala.",
  workHowMany: "Uno por proyecto",
  workWho: "Agentes y personas, por objetivo y tarea",
  workFades: "Se vacía cuando el objetivo se cierra",
  workExample:
    "El objetivo «Lanzar la página de inicio de sesión» con sus tareas, quién tiene cada una y sus notas.",
  workHead: "La corteza prefrontal",
  workHeadText:
    "Detrás de la frente, la parte delantera del cerebro sostiene lo que haces ahora mismo y te mantiene en la tarea. Cuando la tarea termina, la suelta.",
  shortKind: "Memoria a corto plazo · en lo profundo",
  shortSay:
    "Notas frescas de hoy y de esta semana. Cualquiera puede dejar cosas aquí; las notas de los agentes llegan como propuestas.",
  shortHowMany: "Muchas, una por defecto",
  shortWho: "Cualquiera; los agentes llegan como propuesta",
  shortFades: "Sí, salvo que se use o se conserve",
  shortExample: "«Zakai dijo que Nanogres ya tiene pgvector 0.8.1.»",
  shortHead: "El hipocampo",
  shortHeadText:
    "Dos pequeñas formas curvadas en lo profundo de cada lado del cerebro reciben las experiencias nuevas y las guardan un tiempo. Después, sobre todo durante el sueño, el cerebro decide qué conservar.",
  longKind: "Memoria a largo plazo · el cerebro exterior",
  longSay:
    "Lo que vale la pena conservar: decisiones, hechos y lecciones, por tema. La búsqueda los encuentra por palabras y, más adelante, también por significado.",
  longHowMany: "Muchas, una por defecto",
  longWho: "Los agentes proponen, tú apruebas",
  longFades: "Nunca",
  longExample:
    "Decisión: «Alojar todo en Vercel, mantener Express.» Con el porqué y quién lo decidió.",
  longHead: "La corteza",
  longHeadText:
    "Los recuerdos duraderos se reparten por la capa exterior plegada del cerebro, enlazados entre sí. Por eso un recuerdo puede traer otro.",
  journeyEyebrow: "Un día con sky-brain",
  journeyTitle: "Cómo sube un recuerdo",
  journeyText:
    "Nada sube de capa por sí solo. Los agentes proponen, y tú conservas o descartas.",
  step: "PASO {n}",
  step1Title: "Un agente anota",
  step1Text:
    "Mientras trabaja contigo, Claude guarda una nota con un resumen de una línea. Llega a tu Bandeja de entrada como propuesta.",
  step2Title: "Se toma una tarea",
  step2Text:
    "Cuando un agente toma una tarea de tu tablero, recibe un paquete de contexto delimitado: la Memoria personal, tus reglas y las entradas relevantes.",
  step3Title: "Se proponen lecciones",
  step3Text:
    "Cuando la tarea termina, el agente informa y propone hasta tres lecciones que aprendió.",
  step4Title: "Conservas lo que importa",
  step4Text:
    "Conserva una nota y se convierte en una entrada de la Memoria a largo plazo que apunta a su origen. Descártala y se desvanece.",
  trustEyebrow: "Tú tienes el control",
  trustTitle: "Tu cerebro, tus reglas",
  trust1Title: "Los agentes proponen, tú apruebas",
  trust1Text:
    "Cada entrada tiene un nivel de confianza. Los agentes escriben como propuesta. Solo tú lo subes.",
  quarantined: "retenido",
  proposed: "propuesto",
  approved: "aprobado",
  trust2Title: "El conocimiento tiene un tipo",
  trust2Text:
    "Una decisión no es una suposición. Cada entrada es un hecho, una decisión, una hipótesis, una observación o una fuente externa, y cada cambio se conserva.",
  trust3Title: "Comparte una memoria a la vez",
  trust3Text:
    "Invita a alguien a una sola memoria, como «Familia» o «Reforma de la cocina». La Memoria personal nunca se comparte.",
  worksWith: "Funciona con",
  anyMcp: "cualquier cliente MCP",
  finalTitle: "¿Conectamos tu cerebro?",
  finalText:
    "Inicia sesión con cualquier cuenta de Perminister con el correo verificado. Tendrás tu propio cerebro privado.",
  foot: "Cada recuerdo, una estrella. Cada enlace, una línea.",
  consentAsk: "{app} quiere usar tu sky-brain",
  anApp: "Una aplicación",
  consentBrain: "Cerebro que quieres conectar",
  chooseBrain: "Elige un cerebro",
  noBrains: "Necesitas acceso a un cerebro para conectarte.",
  signedInAs: "Sesión iniciada como",
  you: "tu cuenta",
  returnsTo: "Te devuelve a",
  access: "Acceso",
  deny: "Denegar",
  allow: "Permitir",
  consentFine:
    "Permite solo aplicaciones de confianza. Usarán sky-brain en tu nombre, con el acceso indicado arriba.",
  unknownAddress: "una dirección desconocida",
  signInOnly: "solo tu inicio de sesión",
  consentSaving: "Guardando tu elección…",
  consentReturning: "Volviendo a tu aplicación…",
  consentExpired:
    "La solicitud de conexión ha caducado o no es válida. Inicia una nueva conexión desde tu aplicación.",
  consentBrainUnavailable:
    "Tu acceso a ese cerebro ha cambiado. Elige uno que esté disponible.",
  consentSignIn: "Volver a iniciar sesión",
  consentRetry: "Reintentar",
  maybeSignedOut:
    "Vuelve a iniciar sesión para terminar de conectar esta aplicación.",
  consentFailed: "No se pudo completar la conexión. Inténtalo de nuevo.",
  language: "Idioma",
  theme: "Tema",
  themeSystem: "Sistema",
  themeLight: "Claro",
  themeDark: "Oscuro",
};
