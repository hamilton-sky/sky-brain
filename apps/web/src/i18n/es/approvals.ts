import type { MessageCatalog } from "panel-frame-ui";
import type { ApprovalsKey } from "../en/index.ts";

export const approvals: MessageCatalog<ApprovalsKey> = {
  "approval.proposalDetails": "Detalles de la propuesta",
  "approval.repeated": "{count} solicitudes iguales",
  "approval.conflict": "Contradice una decisión aprobada",
  "approval.previous": "Texto anterior",
  "approval.proposed": "Texto propuesto",
  "approval.removed": "Texto eliminado",
  "approval.added": "Texto añadido",
  "approval.wholeRequest":
    "Estos botones se aplican a los {count} elementos de la solicitud.",
  "approval.backToChat": "Puedes volver al chat; el agente verá la respuesta.",
  "approval.pick": "Elige algo",
  "approval.approveAll": {
    one: "Aprobar el único elemento",
    other: "Aprobar los {count} elementos",
  },
  "approval.rejectItems": {
    one: "Rechazar 1 elemento",
    other: "Rechazar {count} elementos",
  },
  "approval.approveN": "Aprobar {count}",
  "approval.rejectN": "Rechazar {count}",
  "approval.approveReject": "Aprobar {approve}, rechazar {reject}",
  "approval.sendFailed":
    "No se pudieron enviar {failed} de {total} (caducaron o cambiaron). El resto está hecho.",
  "approval.allLabel": "Aprobar todo",
  "approval.waiting": {
    one: "1 solicitud en espera",
    other: "{count} solicitudes en espera",
  },
  "approval.untick": "Desmarca lo que no quieras; se queda como está.",
  "approval.sending": "Enviando…",
  "approval.none": "Nada en espera",
  "approval.noneHint": "Cuando un agente te pida aprobar algo, aparecerá aquí.",
  "approval.status.pending": "Te espera",
  "approval.status.approved": "Hecho",
  "approval.status.rejected": "Rechazado",
  "approval.status.expired": "Caducó: pídeselo al agente de nuevo",
  "approval.status.superseded":
    "Algo cambió desde que se pidió: no se aplicó nada",
  "approval.outcome.approved": "Aprobado",
  "approval.outcome.rejected": "Rechazado",
  "approval.outcome.skipped": "Se quedó como estaba",
  "approval.outcome.archived": "Archivado",
  "approval.outcome.keptOnBoard": "Se quedó en el tablero",
  "approval.already.approved": "Ya aprobado",
  "approval.already.rejected": "Ya rechazado",
  "approval.already.skipped": "Ya se quedó como estaba",
  "approval.already.archived": "Ya archivado",
  "approval.already.keptOnBoard": "Ya se quedó en el tablero",
  "approval.target.core": "Quién eres; solo tú escribes aquí",
  "approval.target.long": "Memoria a largo plazo: lo que perdura",
  "approval.target.short": "Bandeja de entrada: se queda aquí y se desvanece",
  "approval.approveItem": "Aprobar «{title}»",
  "approval.kind.archive": "Archivo",
  "approval.kind.goal": "Objetivo",
  "approval.kind.keeper": "Guardián",
  "approval.kind.memory": "Memoria",
  "approval.inPart": "en {part}",
  "approval.changed": "cambió desde que se pidió",
  "approval.saveTo": "Guardar en",
  "approval.retype":
    "Ya conservado: esto solo pide cambiar su tipo de memoria.",
  "approval.file":
    "Ya conservado: esto pide conservarlo también en la parte que elijas.",
  "approval.rejectArchive": "Se queda en el tablero tal como está.",
  "approval.rejectGoal": "El objetivo se cancelará.",
  "approval.rejectKeeper": "El guardián se queda como está.",
  "approval.rejectKept": "Se queda donde está, todavía conservado.",
  "approval.rejectNote": "La nota se rechazará; los agentes dejarán de verla.",
  "approval.undoReject": "Deshacer el rechazo",
  "approval.askedBy": "Lo pide {who}",
  "approval.expiresIn": {
    one: "caduca en 1 min",
    other: "caduca en {count} min",
  },
  "approval.archiveNote":
    "Estos objetivos están hechos y archivados en la memoria a largo plazo. Un sí quita del tablero cada objetivo marcado; Desarchivar lo devuelve.",
  "approval.elsewhere":
    "Ya lo decidiste en el tablero, así que aquí no queda nada por aprobar.",
  "approval.selectAll": "Seleccionar todo",
  "approval.rejectAll": "Rechazar todo",
  "approval.leftAs": {
    one: "1 se quedó como estaba",
    other: "{count} se quedaron como estaban",
  },
  "notify.title": "Avisarme cuando un agente pregunte",
  "notify.on": "Activar",
  "notify.off": "Desactivar",
  "notify.onHint":
    "Activado en este navegador. Los avisos solo dicen que algo espera; en un ordenador puedes aprobar desde el aviso.",
  "notify.offHint":
    "Recibe un aviso en este dispositivo cuando un agente pida tu aprobación. Nunca muestra lo que dice el elemento.",
  "notify.blocked":
    "Este navegador bloquea las notificaciones de sky-brain. Permítelas en los ajustes del sitio y recarga.",
  "notify.ios":
    "En iPhone y iPad: toca Compartir, luego Añadir a pantalla de inicio, y abre sky-brain desde ahí para activar los avisos.",
  "notify.unsupported":
    "Este navegador no puede recibir avisos. Prueba Chrome, Edge, Firefox o Safari.",
};
