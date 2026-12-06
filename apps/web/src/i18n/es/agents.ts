import type { MessageCatalog } from "panel-frame-ui";
import type { AgentsKey } from "../en/index.ts";

export const agents: MessageCatalog<AgentsKey> = {
  "roles.title": "Roles",
  "roles.new": "Nuevo rol",
  "roles.about":
    "Un rol nombra lo que un agente hace por ti. Los Guardianes cuidan el cerebro en todas las identidades; los Trabajadores pertenecen a una identidad. Los agentes solo proponen; tú apruebas.",
  "roles.none": "Aún no hay roles. Cada aplicación actúa como Invitado.",
  "roles.shortId": "Id corto",
  "roles.kind": "Tipo",
  "roles.worker": "Trabajador",
  "roles.workerHint": "Hace tu trabajo",
  "roles.keeper": "Guardián",
  "roles.keeperHint": "Cuida el cerebro, en todas las identidades",
  "roles.workingNow": "trabajando ahora",
  "roles.waiting": "{count} te esperan",
  "roles.delete": "Eliminar",
  "roles.keeperNoIdentity":
    "Sin identidad: ve todas las identidades, solo propone.",
  "roles.identity": "Identidad",
  "roles.noIdentity": "Sin identidad",
  "roles.noIdentityHint": "Aparece en todas las identidades",
  "roles.underIdentity": "Aparece en esta identidad",
  "roles.doingNow": "Haciendo ahora: {list}",
  "roles.instructions": "Instrucciones",
  "roles.skills": "Habilidades que aprobaste para él:",
  "roles.skillsNote":
    "Hechas con entradas procedimentales aprobadas y etiquetadas para {name}. Solo este agente las recibe; el Entrenador propone cambios y tú apruebas.",
  "role.secretary": "Secretario",
  "role.librarian": "Bibliotecario",
  "role.coach": "Entrenador",
  "role.consolidator": "Consolidador",
  "role.builder": "Constructor",
  "role.reviewer": "Revisor",
  "role.po": "Responsable de producto",
  "role.secretary.job":
    "Clasifica y encamina lo nuevo de la Bandeja de entrada, con una aprobación con Guardar en por elemento",
  "role.librarian.job":
    "Ordena solo la memoria a largo plazo: tipo, resumen, enlaces, duplicados, entradas caducas",
  "role.coach.job":
    "Analiza los objetivos terminados y propone mejores instrucciones para cada agente",
  "role.consolidator.job":
    "Cada noche: convierte episodios en hechos y hábitos, un Resumen de 10 tarjetas como mucho",
  "role.builder.job": "Hace las tareas del tablero en su identidad",
  "role.reviewer.job": "Revisa el trabajo en su identidad",
  "role.po.job": "Planifica objetivos y tareas en su identidad",
  "identities.title": "Identidades",
  "identities.new": "Nueva identidad",
  "identities.about":
    "Eres una sola persona con distintas identidades, como madre o padre, pareja o ingeniería. Un agente elige la identidad que encaja con la conversación, o te pregunta, y entonces solo ve ese lado tuyo y lo que compartes en todas. Una identidad nunca deja ver más a un agente.",
  "identities.none": "Aún no hay identidades. Tus agentes ven todo tu cerebro.",
  "identities.aboutField": "De qué trata este lado tuyo",
  "identity.family": "Familia",
  "identity.family.about": "La casa, los hijos, los planes familiares.",
  "identity.work": "Trabajo",
  "identity.work.about": "El empleo, el equipo, los proyectos.",
  "identity.friends": "Amistades",
  "identity.friends.about": "Las amistades y los planes con ellas.",
  "identity.health": "Salud",
  "identity.health.about": "Salud, sueño, deporte.",
  "apps.title": "Aplicaciones conectadas",
  "apps.about":
    "Elige los roles con los que puede actuar cada aplicación. Con varios, cada escritura va firmada por el rol que la hizo, como Bibliotecario · claude.ai. Fija una identidad o deja que la aplicación elija la que encaje en cada conversación.",
  "apps.none":
    "Aún no hay ninguna aplicación conectada. Primero añade sky-brain como conector en claude.ai o Claude Code.",
  "apps.doubled":
    "Una aplicación que aparece dos veces se conectó dos veces. Cada conexión conserva sus propios roles e identidad.",
  "apps.connection": "Conexión …{id}",
  "apps.perChat": "Elige en cada conversación",
  "apps.perChatHint": "El agente elige la identidad que encaja, o pregunta",
  "apps.always": "Siempre {name}",
  "apps.alwaysHint": "Nunca ve tus otras identidades",
  "apps.guest":
    "Invitado: puede tomar cualquiera de tus roles y firma cada escritura con el que nombra.",
  "apps.alwaysRole": "Siempre {name}: cada escritura se firma así.",
  "apps.worksAs":
    "Trabaja como {list}: cada escritura va firmada por el rol que la hace.",
  "apps.actsAs": "Actúa como",
  "agents.search.roles": "Buscar roles",
  "agents.search.identities": "Buscar identidades",
  "agents.search.apps": "Buscar aplicaciones conectadas",
  "agents.noMatches": "No hay coincidencias.",
  "apps.disconnect": "Desconectar",
  "apps.disconnecting": "Desconectando…",
  "apps.disconnectConnection": "Desconectar {name}, conexión terminada en {id}",
  "apps.disconnectTitle": "¿Desconectar {name}?",
  "apps.disconnectScope":
    "Esta conexión perderá el acceso a todos los cerebros de tu cuenta.",
  "apps.addRoleFirst": "Añade primero un rol en la pestaña Roles.",
};
