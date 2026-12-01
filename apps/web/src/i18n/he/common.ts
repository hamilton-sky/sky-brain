import type { MessageCatalog } from "panel-frame-ui";
import type { CommonKey } from "../en/index.ts";

export const common: MessageCatalog<CommonKey> = {
  "common.cancel": "ביטול",
  "common.save": "שמירה",
  "common.create": "יצירה",
  "common.rename": "שינוי שם",
  "common.close": "סגירה",
  "common.name": "שם",
  "common.all": "הכול",
  "common.you": "אני",
  "common.quickAdd": "הוספה מהירה",
  "common.loading": "טוען",
  "error.not_found": "לא נמצא, או שאין לך גישה.",
  "error.rate_limited": "יותר מדי בקשות. כדאי לחכות רגע ולנסות שוב.",
  "error.too_large": "הטקסט ארוך מדי.",
  "error.secret_detected": "נראה שיש כאן סוד (מפתח או סיסמה), ולכן זה לא נשמר.",
  "error.humans_only": "רק אדם יכול לעשות את זה.",
  "error.role_cannot_write": "יש לך הרשאת צפייה בלבד במרחב העבודה הזה.",
  "error.unauthenticated": "החיבור הסתיים. יש להתחבר מחדש.",
  "error.invalid_state": "משהו השתנה בינתיים. כדאי לטעון את הדף מחדש.",
  "error.invalid_request": "משהו בבקשה אינו תקין.",
  "error.internal": "משהו השתבש בשרת.",
  "error.network": "אין חיבור ל-sky-brain. כדאי לבדוק את החיבור.",
  "error.push_off": "ההתראות עדיין לא הוגדרו.",
  "error.goal_cancelled": "המטרה בוטלה.",
};
