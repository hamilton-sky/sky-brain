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
  "team.ownerRequired": "נדרשת גישת בעלים",
  "team.ownerOnly": "רק בעלי סביבת העבודה יכולים להזמין אנשים.",
  "team.title": "צוות",
  "team.description":
    "הזמינו אנשים לשתף את סביבת העבודה. בעלים יכולים להזמין עורכים או צופים.",
  "team.workspace": "סביבת עבודה",
  "team.inviteSomeone": "הזמנת משתתף",
  "team.email": "כתובת דוא״ל",
  "team.access": "גישה",
  "team.editor": "עורך: יכול להוסיף ולשנות תוכן משותף",
  "team.viewer": "צופה: יכול לקרוא תוכן משותף",
  "team.identityAccess": "גישה לפי זהות",
  "team.allIdentities": "כל הזהויות",
  "team.identityHelp":
    "בחרו זהות אחת או יותר, או השאירו את כל הזהויות מסומנות.",
  "team.mailHelp": "הזמנות נשלחות כאשר מוגדרים מפתח Resend ושולח מאומת.",
  "team.creating": "יוצר…",
  "team.create": "יצירת הזמנה",
  "team.pending": "הזמנות ממתינות",
  "team.loading": "טוען…",
  "team.empty": "אין הזמנות ממתינות.",
  "team.identity": "זהות",
  "team.unsent": "לא נשלח דוא״ל",
  "team.sending": "שולח…",
  "team.resend": "שליחה חוזרת",
  "team.send": "שליחת דוא״ל",
  "team.cancel": "ביטול",
  "team.cancelled": "ההזמנה בוטלה.",
  "team.accepted": "ההזמנה התקבלה לפני שניתן היה לבטל אותה.",
  "team.sent": "ההזמנה נשלחה אל {email}.",
  "team.sentHelp":
    "ההזמנה נשלחה אל {email}. אפשר לפתוח את הקישור ולהיכנס עם כתובת הדוא״ל המאומתת.",
  "team.saved":
    "ההזמנה עבור {email} נשמרה. הגדירו את הדוא״ל ובחרו בשליחה למטה.",
  "team.createdDate": "נוצרה ב־{date}",
  "team.emailedDate": "נשלחה ב־{date}",
  "team.editorName": "עורך",
  "team.viewerName": "צופה",
};
