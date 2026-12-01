import type { MessageCatalog } from "panel-frame-ui";
import type { CommonKey } from "../en/index.ts";

export const common: MessageCatalog<CommonKey> = {
  "common.cancel": "إلغاء",
  "common.save": "حفظ",
  "common.create": "إنشاء",
  "common.rename": "إعادة تسمية",
  "common.close": "إغلاق",
  "common.name": "الاسم",
  "common.all": "الكل",
  "common.you": "أنا",
  "common.quickAdd": "إضافة سريعة",
  "common.loading": "جارٍ التحميل",
  "error.not_found": "غير موجود، أو لا تتوفر صلاحية الوصول إليه.",
  "error.rate_limited":
    "طلبات كثيرة جدًا. يُرجى الانتظار قليلًا ثم المحاولة مجددًا.",
  "error.too_large": "النص طويل جدًا.",
  "error.secret_detected":
    "يبدو أن هذا سرّ (مفتاح أو كلمة مرور)، لذلك لم يُحفظ.",
  "error.humans_only": "هذا الإجراء متاح لإنسان فقط.",
  "error.role_cannot_write": "صلاحية العرض فقط في مساحة العمل هذه.",
  "error.unauthenticated": "انتهت الجلسة. يُرجى تسجيل الدخول مجددًا.",
  "error.invalid_state": "تغيّر شيء في هذه الأثناء. يُرجى إعادة تحميل الصفحة.",
  "error.invalid_request": "هناك خطأ في الطلب.",
  "error.internal": "حدث خطأ في الخادم.",
  "error.network": "تعذّر الوصول إلى sky-brain. يُرجى التحقق من الاتصال.",
  "error.push_off": "الإشعارات غير مُعدّة بعد.",
  "error.goal_cancelled": "أُلغي الهدف.",
};
