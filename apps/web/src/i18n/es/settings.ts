import type { MessageCatalog } from "panel-frame-ui";
import type { SettingsKey } from "../en/index.ts";

export const settings: MessageCatalog<SettingsKey> = {
  "settings.title": "Ajustes",
  "settings.description": "Cómo se ve sky-brain y el idioma en que habla.",
  "settings.language": "Idioma",
  "settings.languageHint":
    "Cambian los títulos, botones y menús. Lo que escriben tú y tus agentes queda como se escribió. Se guarda en tu cuenta, así que tus otros dispositivos lo siguen.",
  "settings.theme": "Tema",
  "settings.themeHint": "Claro, oscuro o igual que tu dispositivo.",
  "settings.palette": "Paleta de colores",
  "settings.paletteHint":
    "Una para el modo oscuro y otra para el claro. El tema cambia entre ellas. Se guarda en este navegador.",
  "settings.paletteNight": "Noche de constelaciones",
  "settings.paletteDawn": "Carta estelar del alba",
  "team.ownerRequired": "Se requiere ser propietario",
  "team.ownerOnly":
    "Solo el propietario de un espacio puede invitar a personas.",
  "team.title": "Equipo",
  "team.description":
    "Invita a personas a compartir este espacio. Los propietarios pueden invitar a editores o lectores.",
  "team.workspace": "Espacio de trabajo",
  "team.inviteSomeone": "Invitar a alguien",
  "team.email": "Correo electrónico",
  "team.access": "Acceso",
  "team.editor": "Editor: puede añadir y cambiar el trabajo compartido",
  "team.viewer": "Lector: puede ver el trabajo compartido",
  "team.identityAccess": "Acceso por identidad",
  "team.allIdentities": "Todas las identidades",
  "team.identityHelp":
    "Elige una o varias identidades o mantén seleccionadas todas.",
  "team.mailHelp":
    "Los correos de invitación se envían cuando se configura la clave de Resend y un remitente verificado.",
  "team.creating": "Creando…",
  "team.create": "Crear invitación",
  "team.members": "Personas con acceso",
  "team.ownerName": "Propietario",
  "team.noIdentities": "Sin identidades",
  "team.unnamedMember": "Cuenta sin nombre",
  "team.noMembers": "Todavía no hay personas con acceso.",
  "team.membersFailed": "No se pudo cargar la lista de personas con acceso.",
  "team.pending": "Invitaciones pendientes",
  "team.loading": "Cargando…",
  "team.empty": "No hay invitaciones pendientes.",
  "team.identity": "identidad",
  "team.unsent": "correo sin enviar",
  "team.sending": "Enviando…",
  "team.resend": "Reenviar",
  "team.send": "Enviar correo",
  "team.cancel": "Cancelar",
  "team.cancelled": "Invitación cancelada.",
  "team.accepted": "La invitación se aceptó antes de que se pudiera cancelar.",
  "team.sent": "Invitación enviada a {email}.",
  "team.sentHelp":
    "Invitación enviada a {email}. La persona puede abrir el enlace e iniciar sesión con ese correo verificado.",
  "team.saved":
    "Se guardó la invitación para {email}. Configura el correo y elige Enviar correo abajo.",
  "team.createdDate": "creada el {date}",
  "team.emailedDate": "enviada el {date}",
  "team.editorName": "Editor",
  "team.viewerName": "Lector",
};
