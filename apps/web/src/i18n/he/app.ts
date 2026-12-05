import type { MessageCatalog } from "panel-frame-ui";
import type { AppKey } from "../en/index.ts";

export const app: MessageCatalog<AppKey> = {
  "app.signInTitle": "יש להתחבר כדי לראות את הלוח",
  "app.signInBody": "מטרות ומשימות שהסוכנים מציעים מחכות כאן לאישורך.",
  "app.signIn": "התחברות",
  "page.approval.title": "סוכן מבקש אישור",
  "page.approval.description": "זה בדיוק מה שישתנה. האישור נמצא רק בידיים שלך.",
  "page.approvals.description": "כל מה שהסוכנים ביקשו לאשר, במקום אחד.",
  "page.keepers.description":
    "השומרים מטפלים במוח שלך: מתי כל אחד פועל, אם הוא שואל קודם, ואילו עבודות יש לו.",
  "page.board.description":
    "מה שהסוכנים מציעים מחכה כאן, והאישור רק בידיים שלך. אפשר לעבור על רשימת היום, או לראות כל מטרה.",
  "page.agents.title": "תפקידים ואפליקציות מחוברות",
  "page.agents.description":
    "מתן שמות לתפקידים שהסוכנים ממלאים, ובחירת התפקידים של כל אפליקציה.",
  "project.label": "פרויקט",
  "project.rename": "עריכת הפרויקט",
  "project.new": "פרויקט חדש",
  "project.none": "עדיין אין פרויקטים",
  "project.noneHint": "יצירת פרויקט פותחת לוח חדש.",
  "project.workspace": "מרחב עבודה",
  "project.identity": "זהות",
  "project.allIdentities": "כל הזהויות",
  "project.noIdentity": "בלי זהות (משותף)",
  "project.noneForIdentity": "עדיין אין פרויקטים לזהות הזו",
  "project.keepersBoard": "לוח השומרים",
  "project.allProjects": "כל הפרויקטים",
};
