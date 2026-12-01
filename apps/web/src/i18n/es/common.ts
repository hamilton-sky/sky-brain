import type { MessageCatalog } from "panel-frame-ui";
import type { CommonKey } from "../en/index.ts";

export const common: MessageCatalog<CommonKey> = {
  "common.cancel": "Cancelar",
  "common.save": "Guardar",
  "common.create": "Crear",
  "common.rename": "Renombrar",
  "common.close": "Cerrar",
  "common.name": "Nombre",
  "common.all": "Todo",
  "common.you": "Tú",
  "common.quickAdd": "Añadir rápido",
  "common.loading": "Cargando",
  "error.not_found": "No encontrado, o no tienes acceso.",
  "error.rate_limited":
    "Demasiadas solicitudes. Espera un momento y vuelve a intentarlo.",
  "error.too_large": "Es demasiado largo.",
  "error.secret_detected":
    "Parece un secreto (una clave o una contraseña), así que no se guardó.",
  "error.humans_only": "Solo una persona puede hacer esto.",
  "error.role_cannot_write": "Solo puedes ver este espacio de trabajo.",
  "error.unauthenticated": "Se cerró la sesión. Vuelve a iniciar sesión.",
  "error.invalid_state": "Esto cambió mientras tanto. Recarga para verlo.",
  "error.invalid_request": "Algo en la solicitud no es correcto.",
  "error.internal": "Algo salió mal en el servidor.",
  "error.network": "No se pudo conectar con sky-brain. Revisa la conexión.",
  "error.push_off": "Las notificaciones aún no están configuradas.",
  "error.goal_cancelled": "El objetivo se canceló.",
};
