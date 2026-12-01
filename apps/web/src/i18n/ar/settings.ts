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
};
