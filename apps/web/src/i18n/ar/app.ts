import type { MessageCatalog } from "panel-frame-ui";
import type { AppKey } from "../en/index.ts";

export const app: MessageCatalog<AppKey> = {
  "app.signInTitle": "سجّل الدخول لعرض لوحتك",
  "app.signInBody": "الأهداف والمهام التي يقترحها وكلاؤك تنتظر موافقتك هنا.",
  "app.signIn": "تسجيل الدخول",
  "page.approval.title": "وكيل يطلب",
  "page.approval.description":
    "هذا بالضبط ما سيتغيّر. الموافقة لصاحب الحساب وحده.",
  "page.approvals.description": "كل ما طلب وكلاؤك موافقتك عليه، في مكان واحد.",
  "page.keepers.description":
    "يعتني الحُرّاس بدماغك: متى يعمل كلٌّ منهم، وهل يسأل أولًا، وما مهامه.",
  "page.board.description":
    "ما يقترحه وكلاؤك ينتظر هنا. الموافقة لك وحدك. راجِع قائمة اليوم أو اعرض كل الأهداف.",
  "page.agents.title": "الأدوار والتطبيقات المتصلة",
  "page.agents.description":
    "سمِّ الأدوار التي يؤديها وكلاؤك، واختر الأدوار التي يعمل بها كل تطبيق.",
  "project.label": "المشروع",
  "project.rename": "تعديل المشروع",
  "project.new": "مشروع جديد",
  "project.none": "لا توجد مشاريع بعد",
  "project.noneHint": "أنشئ مشروعًا لبدء لوحة.",
  "project.workspace": "مساحة العمل",
  "project.identity": "الهوية",
  "project.allIdentities": "كل الهويات",
  "project.noIdentity": "بلا هوية (مشترك)",
  "project.noneForIdentity": "لا مشاريع لهذه الهوية بعد",
  "project.keepersBoard": "لوحة الحراس",
  "project.allProjects": "كل المشاريع",
};
