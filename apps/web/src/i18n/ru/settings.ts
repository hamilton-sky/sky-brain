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
  "settings.palette": "Цветовая палитра",
  "settings.paletteHint":
    "Одна для тёмной темы и одна для светлой. Тема переключается между ними. Хранится в этом браузере.",
  "settings.paletteNight": "Ночь созвездий",
  "settings.paletteDawn": "Звёздная карта рассвета",
  "team.ownerRequired": "Нужны права владельца",
  "team.ownerOnly":
    "Приглашать людей может только владелец рабочего пространства.",
  "team.title": "Команда",
  "team.description":
    "Пригласите людей в рабочее пространство. Владельцы могут приглашать редакторов и читателей.",
  "team.workspace": "Рабочее пространство",
  "team.inviteSomeone": "Пригласить участника",
  "team.email": "Адрес электронной почты",
  "team.access": "Доступ",
  "team.editor": "Редактор: может добавлять и менять общие материалы",
  "team.viewer": "Читатель: может читать общие материалы",
  "team.identityAccess": "Доступ по идентичности",
  "team.allIdentities": "Все идентичности",
  "team.identityHelp":
    "Выберите одну или несколько идентичностей или оставьте выбранными все.",
  "team.mailHelp":
    "Письма отправляются, когда настроены ключ Resend и подтверждённый отправитель.",
  "team.creating": "Создаётся…",
  "team.create": "Создать приглашение",
  "team.members": "Люди с доступом",
  "team.ownerName": "Владелец",
  "team.noIdentities": "Нет доступных профилей",
  "team.unnamedMember": "Аккаунт без имени",
  "team.noMembers": "Пока ни у кого нет доступа.",
  "team.membersFailed": "Не удалось загрузить список людей с доступом.",
  "team.pending": "Ожидающие приглашения",
  "team.loading": "Загрузка…",
  "team.empty": "Нет ожидающих приглашений.",
  "team.identity": "идентичность",
  "team.unsent": "письмо не отправлено",
  "team.sending": "Отправляется…",
  "team.resend": "Отправить снова",
  "team.send": "Отправить письмо",
  "team.cancel": "Отменить",
  "team.cancelled": "Приглашение отменено.",
  "team.accepted": "Приглашение приняли до отмены.",
  "team.sent": "Приглашение отправлено на {email}.",
  "team.sentHelp":
    "Приглашение отправлено на {email}. Чтобы присоединиться, откройте ссылку и войдите с этим подтверждённым адресом.",
  "team.saved":
    "Приглашение для {email} сохранено. Настройте почту и нажмите кнопку отправки ниже.",
  "team.createdDate": "создано {date}",
  "team.emailedDate": "отправлено {date}",
  "team.editorName": "Редактор",
  "team.viewerName": "Читатель",
};
