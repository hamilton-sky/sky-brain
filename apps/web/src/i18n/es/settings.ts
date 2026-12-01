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
};
