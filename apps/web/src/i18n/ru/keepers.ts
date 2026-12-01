import type { MessageCatalog } from "panel-frame-ui";
import type { KeepersKey } from "../en/index.ts";

export const keepers: MessageCatalog<KeepersKey> = {
  "keepers.heartbeat": "Пульс",
  "keepers.never": "Никогда",
  "keepers.stale": "Давно не было",
  "keepers.healthy": "В порядке",
  "keepers.notSetUp": "Ещё не настроен",
  "keepers.staleSince": "Последняя отметка {when}: возможно, он остановился",
  "keepers.checkedIn": "Отметка {when}",
  "keepers.heartbeatAbout":
    "{status}. Процедура в Claude отмечается четыре раза в день и выполняет задания, которым пришёл срок.",
  "keepers.setUp": "Настроить пульс",
  "keepers.setUpBody":
    "Создайте в Claude (claude.ai или Claude Code) запланированную задачу с коннектором sky-brain, которая запускается в 03:05, 08:05, 13:05 и 18:05, и вставьте это как её запрос.",
  "keepers.copy": "Скопировать",
  "keepers.modeLabel": "Режим: {name}",
  "keepers.mode.ask": "Спрашивать меня",
  "keepers.mode.auto": "Самостоятельно",
  "keepers.mode.off": "Выключен",
  "keepers.modeHint.ask":
    "Каждый запуск ждёт вашего «Одобрить» здесь. Не больше 3 уведомлений в день и ни одного ночью.",
  "keepers.modeHint.auto":
    "Запускается без вопросов. Но всё равно только предлагает: каждое изменение приходит вам на одобрение.",
  "keepers.modeHint.off":
    "Никогда не запускается, и для него ничего не ставится в очередь.",
  "keepers.edit": "Изменить",
  "keepers.pause": "Приостановить",
  "keepers.resume": "Продолжить",
  "keepers.lastRun": "Последний запуск",
  "keepers.nextRun": "Следующий запуск",
  "keepers.notPlanned": "Не запланирован",
  "keepers.whenWork": "Когда есть работа",
  "keepers.ready": "Готово",
  "keepers.readyCount": {
    one: "{count} одобрено, к следующей отметке",
    other: "{count} одобрено, к следующей отметке",
  },
  "keepers.approve": "Одобрить",
  "keepers.skip": "Пропустить",
  "keeper.secretary.job":
    "Определяет тип и место новых записей во Входящих и присылает вам одно одобрение.",
  "keeper.librarian.job":
    "Раскладывает сохранённое и выполненные цели в долговременную память.",
  "keeper.coach.job":
    "Разбирает завершённые цели и предлагает лучшие инструкции для каждого агента.",
  "keeper.consolidator.job":
    "Превращает недавние эпизоды в факты и привычки: ваш ночной дайджест.",
  "keeperState.on": "Включён",
  "keeperState.ask": "Сначала спрашивает",
  "keeperState.paused": "Приостановлен",
  "keeperState.off": "Выключен",
  "keeperState.not-on": "Не включён",
  "jobs.title": "Задания",
  "jobs.waiting": "Ждут вас: {count}",
  "jobs.queued": "В очереди: {count}",
  "jobs.running": "Выполняются: {count}",
  "jobs.done": "Готово: {count}",
  "jobs.failed": "Сбоев: {count}",
  "schedule.runs": "Запуск",
  "schedule.every": "Каждые",
  "schedule.at": "В",
  "schedule.days": "Дни",
  "schedule.kind.hourly": "Каждые несколько часов",
  "schedule.kind.daily": "Ежедневно",
  "schedule.kind.weekly": "Еженедельно",
  "schedule.kind.none": "Только когда есть работа",
  "schedule.hours": {
    one: "{count} час",
    few: "{count} часа",
    many: "{count} часов",
    other: "{count} часа",
  },
  "schedule.pickDay": "Выберите хотя бы один день.",
  "schedule.preview": "{text} ({zone}).",
  "schedule.previewNext": "{text}. Следующий: {when} ({zone}).",
  "schedule.text.none": "Только когда есть работа",
  "schedule.text.hourly": {
    one: "Каждый час",
    few: "Каждые {count} часа",
    many: "Каждые {count} часов",
    other: "Каждые {count} часа",
  },
  "schedule.text.daily": "Ежедневно в {at}",
  "schedule.text.weekly": "{days} в {at}",
  "schedule.text.everyDay": "Каждый день",
};
