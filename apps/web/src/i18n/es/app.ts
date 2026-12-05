import type { MessageCatalog } from "panel-frame-ui";
import type { AppKey } from "../en/index.ts";

export const app: MessageCatalog<AppKey> = {
  "app.signInTitle": "Inicia sesión para ver tu tablero",
  "app.signInBody":
    "Los objetivos y tareas que proponen tus agentes esperan aquí tu aprobación.",
  "app.signIn": "Iniciar sesión",
  "page.approval.title": "Un agente pregunta",
  "page.approval.description":
    "Esto es exactamente lo que cambiará. Solo tú puedes aprobarlo.",
  "page.approvals.description":
    "Lo que tus agentes te pidieron aprobar, en un solo lugar.",
  "page.keepers.description":
    "Los Guardianes cuidan tu cerebro: cuándo se ejecuta cada uno, si te pregunta antes y sus trabajos.",
  "page.board.description":
    "Lo que proponen tus agentes espera aquí. Solo tú apruebas. Revisa la lista de hoy o mira todos los objetivos.",
  "page.agents.title": "Roles y aplicaciones conectadas",
  "page.agents.description":
    "Nombra los roles que tienen tus agentes y elige los roles con los que actúa cada aplicación.",
  "project.label": "Proyecto",
  "project.rename": "Editar proyecto",
  "project.new": "Nuevo proyecto",
  "project.none": "Aún no hay proyectos",
  "project.noneHint": "Crea un proyecto para empezar un tablero.",
  "project.workspace": "Espacio de trabajo",
  "project.identity": "Identidad",
  "project.allIdentities": "Todas las identidades",
  "project.noIdentity": "Sin identidad (compartido)",
  "project.noneForIdentity": "Aún no hay proyectos de esta identidad",
  "project.keepersBoard": "Tablero de Guardianes",
  "project.allProjects": "Todos los proyectos",
};
