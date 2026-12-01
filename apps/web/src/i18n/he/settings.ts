import type { MessageCatalog } from "panel-frame-ui";
import type { SettingsKey } from "../en/index.ts";

export const settings: MessageCatalog<SettingsKey> = {
  "settings.title": "הגדרות",
  "settings.description": "המראה של sky-brain והשפה שבה הוא מדבר.",
  "settings.language": "שפה",
  "settings.languageHint":
    "כותרות, כפתורים ותפריטים מתחלפים. מה שנכתב על ידך ועל ידי הסוכנים נשאר כפי שנכתב. הבחירה נשמרת בחשבון, כך שגם המכשירים האחרים מתעדכנים.",
  "settings.theme": "ערכת נושא",
  "settings.themeHint": "בהיר, כהה, או לפי המכשיר.",
  "settings.palette": "ערכת צבעים",
  "settings.paletteHint":
    "אחת לכהה ואחת לבהיר. ערכת הנושא עוברת ביניהן. הבחירה נשמרת בדפדפן הזה.",
  "settings.paletteNight": "ליל כוכבים",
  "settings.paletteDawn": "מפת כוכבים בשחר",
};
