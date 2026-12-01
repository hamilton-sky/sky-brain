import type { MessageCatalog } from "panel-frame-ui";
import type { AgentsKey } from "../en/index.ts";

export const agents: MessageCatalog<AgentsKey> = {
  "roles.title": "תפקידים",
  "roles.new": "תפקיד חדש",
  "roles.about":
    "תפקיד מגדיר מה סוכן עושה בשבילך. השומרים מטפלים במוח תחת כל זהות; העובדים שייכים לזהות אחת. סוכנים רק מציעים, והאישור בידיים שלך.",
  "roles.none": "עדיין אין תפקידים. כל אפליקציה פועלת כאורח.",
  "roles.shortId": "מזהה קצר",
  "roles.kind": "סוג",
  "roles.worker": "עובד",
  "roles.workerHint": "עושה את העבודה שלך",
  "roles.keeper": "שומר",
  "roles.keeperHint": "מטפל במוח, תחת כל זהות",
  "roles.workingNow": "עובד עכשיו",
  "roles.waiting": "{count} מחכים לך",
  "roles.delete": "מחיקה",
  "roles.keeperNoIdentity": "בלי זהות: רואה את כל הזהויות, ורק מציע.",
  "roles.identity": "זהות",
  "roles.noIdentity": "בלי זהות",
  "roles.noIdentityHint": "מופיע תחת כל זהות",
  "roles.underIdentity": "מופיע תחת הזהות הזו",
  "roles.doingNow": "עושה עכשיו: {list}",
  "roles.instructions": "הנחיות",
  "roles.skills": "מיומנויות שאישרת לו:",
  "roles.skillsNote":
    "נבנה מרשומות פרוצדורליות מאושרות שתויגו עבור {name}. רק הסוכן הזה מקבל אותן; המאמן מציע שינויים, והאישור בידיים שלך.",
  "role.secretary": "מזכיר",
  "role.librarian": "ספרן",
  "role.coach": "מאמן",
  "role.consolidator": "מאחד",
  "role.builder": "בונה",
  "role.reviewer": "סוקר",
  "role.po": "מנהל מוצר",
  "role.secretary.job":
    "ממיין ומנתב פריטים חדשים בתיבה הנכנסת, עם בקשת אישור אחת ו״שמירה אל״ לכל פריט",
  "role.librarian.job":
    "מסדר רק את הזיכרון לטווח ארוך: סוג, תקציר, קישורים, כפילויות ורשומות ישנות",
  "role.coach.job": "מסכם מטרות שהושלמו ומציע הנחיות טובות יותר לכל סוכן",
  "role.consolidator.job":
    "בכל לילה: הופך אירועים לעובדות ולהרגלים, בתקציר אחד של עד 10 כרטיסים",
  "role.builder.job": "מבצע את המשימות בלוח תחת הזהות שלו",
  "role.reviewer.job": "בודק את העבודה תחת הזהות שלו",
  "role.po.job": "מתכנן מטרות ומשימות תחת הזהות שלו",
  "identities.title": "זהויות",
  "identities.new": "זהות חדשה",
  "identities.about":
    "יש לך עצמי אחד עם זהויות שונות, כמו הורה, בן או בת זוג, או מהנדס. סוכן בוחר את הזהות שמתאימה לשיחה, או שואל, ואז רואה רק את הצד הזה שלך ואת העצמי המשותף. זהות אף פעם לא מאפשרת לסוכן לראות יותר.",
  "identities.none": "עדיין אין זהויות. הסוכנים רואים את המוח כולו.",
  "identities.aboutField": "במה עוסק הצד הזה שלך",
  "identity.family": "משפחה",
  "identity.family.about": "הבית, הילדים, תוכניות משפחתיות.",
  "identity.work": "עבודה",
  "identity.work.about": "העבודה, הצוות, הפרויקטים.",
  "identity.friends": "חברים",
  "identity.friends.about": "חברים ותוכניות איתם.",
  "identity.health": "בריאות",
  "identity.health.about": "בריאות, שינה, ספורט.",
  "apps.title": "אפליקציות מחוברות",
  "apps.about":
    "בחירת התפקידים שכל אפליקציה יכולה למלא. כשיש כמה, כל כתיבה חתומה בתפקיד שביצע אותה, למשל ספרן · claude.ai. אפשר לקבוע זהות, או לתת לאפליקציה לבחור את המתאימה לכל שיחה.",
  "apps.none":
    "עדיין לא חוברה אף אפליקציה. קודם יש להוסיף את sky-brain כמחבר ב-claude.ai או ב-Claude Code.",
  "apps.doubled":
    "אפליקציה שמופיעה פעמיים התחברה פעמיים. לכל חיבור יש תפקידים וזהות משלו.",
  "apps.connection": "חיבור …{id}",
  "apps.perChat": "בחירה לפי שיחה",
  "apps.perChatHint": "הסוכן בוחר את הזהות המתאימה, או שואל",
  "apps.always": "תמיד {name}",
  "apps.alwaysHint": "לעולם לא רואה את שאר הזהויות שלך",
  "apps.guest":
    "אורח: יכול למלא כל אחד מהתפקידים שלך, וחותם כל כתיבה בתפקיד שהוא מציין.",
  "apps.alwaysRole": "תמיד {name}: כל כתיבה נחתמת כך.",
  "apps.worksAs": "פועל כ{list}: כל כתיבה נחתמת בתפקיד שביצע אותה.",
  "apps.actsAs": "פועל בתור",
  "apps.addRoleFirst": "קודם יש להוסיף תפקיד למעלה.",
};
