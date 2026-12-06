import type { MessageCatalog } from "panel-frame-ui";
import type { SettingsKey } from "../en/index.ts";

export const settings: MessageCatalog<SettingsKey> = {
  "settings.title": "الإعدادات",
  "settings.description": "مظهر sky-brain واللغة التي يتحدث بها.",
  "settings.language": "اللغة",
  "settings.languageHint":
    "تتغيّر العناوين والأزرار والقوائم. ما تكتبه أنت ووكلاؤك يبقى كما كُتب. يُحفظ الاختيار في الحساب، فتتبعه أجهزتك الأخرى.",
  "settings.theme": "السمة",
  "settings.themeHint": "فاتحة أو داكنة أو حسب الجهاز.",
  "settings.palette": "لوحة الألوان",
  "settings.paletteHint":
    "واحدة للوضع الداكن وأخرى للفاتح. تنتقل السمة بينهما. تُحفظ في هذا المتصفح.",
  "settings.paletteNight": "ليل الكوكبات",
  "settings.paletteDawn": "خريطة نجوم الفجر",
  "team.ownerRequired": "يلزم وصول المالك",
  "team.ownerOnly": "يمكن لمالك مساحة العمل وحده دعوة الآخرين.",
  "team.title": "الفريق",
  "team.description":
    "ادعُ أشخاصًا لمشاركة مساحة العمل. يمكن للمالكين دعوة محررين أو مشاهدين.",
  "team.workspace": "مساحة العمل",
  "team.inviteSomeone": "دعوة شخص",
  "team.email": "عنوان البريد الإلكتروني",
  "team.access": "الوصول",
  "team.editor": "محرر: يمكنه إضافة العمل المشترك وتعديله",
  "team.viewer": "مشاهد: يمكنه قراءة العمل المشترك",
  "team.identityAccess": "الوصول حسب الهوية",
  "team.allIdentities": "جميع الهويات",
  "team.identityHelp": "اختر هوية واحدة أو أكثر، أو أبقِ جميع الهويات محددة.",
  "team.mailHelp": "تُرسل الدعوات عند إعداد مفتاح Resend ومرسل موثّق.",
  "team.creating": "جارٍ الإنشاء…",
  "team.create": "إنشاء دعوة",
  "team.pending": "الدعوات المعلّقة",
  "team.loading": "جارٍ التحميل…",
  "team.empty": "لا توجد دعوات معلّقة.",
  "team.identity": "هوية",
  "team.unsent": "لم يُرسل البريد",
  "team.sending": "جارٍ الإرسال…",
  "team.resend": "إعادة الإرسال",
  "team.send": "إرسال بريد إلكتروني",
  "team.cancel": "إلغاء",
  "team.cancelled": "أُلغيت الدعوة.",
  "team.accepted": "قُبلت الدعوة قبل إلغائها.",
  "team.sent": "أُرسلت الدعوة إلى {email}.",
  "team.sentHelp":
    "أُرسلت الدعوة إلى {email}. يمكن فتح الرابط وتسجيل الدخول بهذا البريد الموثّق.",
  "team.saved":
    "حُفظت الدعوة لـ {email}. اضبط إعدادات البريد ثم اختر الإرسال أدناه.",
  "team.createdDate": "أُنشئت في {date}",
  "team.emailedDate": "أُرسلت في {date}",
  "team.editorName": "محرر",
  "team.viewerName": "مشاهد",
};
