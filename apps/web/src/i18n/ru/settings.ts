import type { MessageCatalog } from "panel-frame-ui";
import type { SettingsKey } from "../en/index.ts";

export const settings: MessageCatalog<SettingsKey> = {
  "settings.title": "Настройки",
  "settings.description": "Как выглядит sky-brain и на каком языке он говорит.",
  "settings.language": "Язык",
  "settings.languageHint":
    "Меняются заголовки, кнопки и меню. То, что пишете вы и ваши агенты, остаётся как написано. Выбор сохраняется в учётной записи, поэтому другие устройства тоже переключатся.",
  "settings.theme": "Тема",
  "settings.themeHint": "Светлая, тёмная или как на устройстве.",
};
