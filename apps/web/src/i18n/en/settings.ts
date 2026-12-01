// The Settings page (D78): the interface language and the theme.
import type { MessageCatalog } from "panel-frame-ui";

export const settings = {
  "settings.title": "Settings",
  "settings.description": "How sky-brain looks, and the language it speaks.",
  "settings.language": "Language",
  "settings.languageHint":
    "Titles, buttons and menus change. What you and your agents write stays as written. Saved on your account, so your other devices follow.",
  "settings.theme": "Theme",
  "settings.themeHint": "Light, dark, or the same as your device.",
  "settings.palette": "Color palette",
  "settings.paletteHint":
    "One for dark and one for light. The theme switches between them. Kept in this browser.",
  "settings.paletteNight": "Constellation Night",
  "settings.paletteDawn": "Dawn Star Chart",
} as const satisfies MessageCatalog;
