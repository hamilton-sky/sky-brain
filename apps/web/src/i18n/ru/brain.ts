import type { MessageCatalog } from "panel-frame-ui";
import type { BrainKey } from "../en/index.ts";

export const brain: MessageCatalog<BrainKey> = {
  "chooseBrain.title": "Выбор мозга",
  "chooseBrain.description":
    "Откройте свой личный мозг или общий мозг, к которому у вас есть доступ.",
  "chooseBrain.personal": "Личный мозг",
  "chooseBrain.shared": "Общий мозг",
  "chooseBrain.current": "Сейчас открыт",
  "chooseBrain.continuePersonal": "Перейти в мой мозг",
  "chooseBrain.open": "Открыть мозг",
  "chooseBrain.invitations": "Приглашения",
  "chooseBrain.invitedBy": "Приглашение от {name}",
  "chooseBrain.acceptOpen": "Принять и открыть общий мозг",
  "chooseBrain.invitesError": "Не удалось загрузить приглашения.",
  "chooseBrain.retry": "Повторить",
  "chooseBrain.empty": "У вас пока нет мозга или приглашения.",
  "chooseBrain.acceptError":
    "Не удалось открыть общий мозг. Попробуйте ещё раз.",
  "chooseBrain.active": "Активный мозг: {name}. Сменить мозг",
  "chooseBrain.activeWithInvites":
    "Активный мозг: {name}. Сменить мозг или посмотреть приглашения",
  "partAbout.core":
    "Кто вы: языки, ценности, как вам нравится работать. Писать сюда можете только вы, и каждый агент читает это первым.",
  "partAbout.work":
    "Что делается сейчас: цели, их задачи и документы. Когда цель закрывается, то, что стоит сохранить, становится уроками во Входящих.",
  "partAbout.short":
    "Сюда приходит новое, от агентов и от вас. Записи угасают через 30 дней, если их не сохранить.",
  "partAbout.long":
    "То, что остаётся: решения, факты и уроки, которые вы сохранили. Сохранённая заметка указывает, откуда она пришла.",
  "entryKind.fact": "факт",
  "entryKind.decision": "решение",
  "entryKind.hypothesis": "гипотеза",
  "entryKind.observation": "наблюдение",
  "entryKind.external": "внешний источник",
  "brain.title": "Ваш мозг",
  "brain.canvas":
    "Ваш мозг из звёзд, разделённый на части: Память о себе в середине, Доска впереди, Входящие внизу и Долговременная память сзади. Переходите между частями клавишами со стрелками.",
  "brain.focusTitle": "Фокус: {part}",
  "brain.focusHint":
    "Хранители кружат вокруг части; каждая идентичность — дуга со своими Работниками. Esc — назад.",
  "brain.splitHint":
    "Нажмите на часть или используйте стрелки. Двойной щелчок — фокус. Стрелки показывают, что движется сейчас; цветные искры — работающие агенты.",
  "brain.opening": "Открывается…",
  "brain.parts": "Части мозга",
  "brain.readingAgents": "Читаем ваших агентов…",
  "brain.count.work": {
    one: "{n} цель",
    few: "{n} цели",
    many: "{n} целей",
    other: "{n} цели",
  },
  "brain.count.short": "Новых: {n}",
  "brain.count.core": "О вас: {n}",
  "brain.count.long": {
    one: "{n} заметка",
    few: "{n} заметки",
    many: "{n} заметок",
    other: "{n} заметки",
  },
  "brain.cameFrom": "Пришло из: {part}",
  "brain.keptIn": "Сохранено в: {part}",
  "brain.wrote": {
    one: "Написано здесь: {count}, последнее {when}",
    other: "Написано здесь: {count}, последнее {when}",
  },
  "brain.workingOn": "Работает над «{task}»",
  "brain.goalDraft": "цель · черновик, ждёт вас",
  "brain.goalDone": {
    one: "цель · готово {done} из {count} задачи",
    other: "цель · готово {done} из {count} задач",
  },
  "brain.coreAgents":
    "Каждый подключённый агент первым читает Память о себе. Писать в неё не может ни один: только вы.",
  "brain.noAgents": "Сюда пока не писал ни один агент.",
  "brain.workingHere": "работает здесь сейчас",
  "brain.pick": "Выберите часть мозга",
  "brain.reading": "Читаем ваш мозг…",
  "brain.intro":
    "Каждая часть — один слой вашей памяти. Нажмите на часть или на её название под мозгом, чтобы увидеть, какие агенты в ней работают и что в ней хранится. Нажмите на пункт, чтобы перейти к нему.",
  "brain.moving": "Движется сейчас",
  "brain.zoom": "Приблизить эту часть",
  "brain.focus": "Фокус",
  "brain.waiting": "Ждут вас: {count}",
  "brain.askedYou": "Агенты попросили вас одобрить это",
  "brain.review": "Просмотреть",
  "brain.agentsHere": "Агенты в этой части",
  "brain.holds": "Что здесь хранится",
  "brain.search": "Поиск: {part}",
  "brain.noMatch": "В разделе «{part}» нет ничего по запросу «{query}».",
  "brain.empty": "Раздел «{part}» пуст.",
  "brain.open": "Открыть: {part}",
  "brain.openBoard": "Открыть доску",
  "brain.sheetDown": "Показать мозг",
  "brain.sheetUp": "Развернуть панель",
  "brain.wholeBrain": "Весь мозг",
  "flow.0": "каждый агент читает это первым",
  "flow.1": "контекст для каждой задачи",
  "flow.2": "уроки по завершении задачи",
  "flow.3": "сохранено или Консолидатор ночью",
  "flow.4": "вы сохраняете факты о себе",
  "flowLive.0": {
    one: "прочитано для {count} задачи",
    other: "прочитано для {count} задач",
  },
  "flowLive.1": {
    one: "контекст для {count} задачи",
    other: "контекст для {count} задач",
  },
  "flowLive.2": {
    one: "{count} новый урок",
    few: "{count} новых урока",
    many: "{count} новых уроков",
    other: "{count} нового урока",
  },
  "flowLive.3": {
    one: "{count} заметка ждёт вас",
    few: "{count} заметки ждут вас",
    many: "{count} заметок ждут вас",
    other: "{count} заметки ждут вас",
  },
  "flowLive.4": {
    one: "{count} факт ждёт вас",
    few: "{count} факта ждут вас",
    many: "{count} фактов ждут вас",
    other: "{count} факта ждут вас",
  },
  "focus.keeper": "Хранитель",
  "focus.worker": "Работник",
  "focus.newestGoals": "Новейшие цели",
  "focus.byType": "Что хранится, по типу памяти",
  "focus.nothing": "Здесь пока ничего нет.",
  "focus.keepersHere": "Хранители этой части",
  "focus.coreKeepers":
    "Нет: в Память о себе пишете только вы, и каждый агент читает её первым.",
  "focus.noKeeper":
    "Хранителя пока нет. Добавьте его из шаблона на странице «Агенты».",
  "focus.workers": "Работники по идентичностям",
  "focus.noIdentities":
    "Идентичностей пока нет. Создайте её на странице «Агенты».",
  "focus.coreWorkers":
    "Работники читают Память о себе, но никогда в неё не пишут.",
  "focus.noWorkers": "В этой идентичности нет Работников.",
  "focus.pickAgent":
    "Нажмите на Хранителя на внутренней орбите или на Работника в идентичности, чтобы увидеть его здесь.",
  "focus.keeperOf": "Хранитель раздела «{part}», без идентичности",
  "focus.keeperOfBrain": "Хранитель мозга, без идентичности",
  "focus.workerUnder": "Работник в идентичности «{identity}»",
  "focus.workerNone": "Работник, пока без идентичности",
  "focus.workingNow": "работает сейчас",
  "focus.doingNow": "Сейчас делает",
  "focus.idle": "Задач не держит.",
  "focus.proposalsWait": {
    one: "{count} его предложение ждёт вас.",
    few: "{count} его предложения ждут вас.",
    many: "{count} его предложений ждут вас.",
    other: "{count} его предложения ждут вас.",
  },
  "focus.instructions": "Инструкции ({count})",
  "focus.instructionsSkills": "Инструкции ({count} + навыков: {skills})",
  "focus.noTemplate":
    "Без шаблона, поэтому без постоянных строк: только навыки, которые вы одобрили.",
  "focus.panel": "Панель фокуса",
  "focus.agents": "Агенты",
  "focus.agent": "Агент",
  "focus.noAgents":
    "Агентов пока нет. Добавьте Хранителей и Работников на странице «Агенты».",
  "focus.canvas":
    "В фокусе {part}: типы памяти как скопления, Хранители на внутренней орбите и Работники каждой идентичности на внешней. На панели то же самое списком.",
  "focus.onlyYou": "Писать сюда можете только вы",
  "focus.noKeeperHere":
    "Здесь пока нет Хранителя: добавьте его на странице «Агенты»",
  "focus.noWorkersHere": "{identity} · здесь нет Работников",
  "focus.tasks": {
    one: "{count} задача",
    few: "{count} задачи",
    many: "{count} задач",
    other: "{count} задачи",
  },
  "focus.newCount": "Новых: {count}",
  "focus.keptCount": "Сохранено: {count}",
  "focus.lens": "Линза идентичности",
  "focus.allIdentities": "Все идентичности",
  "layer.coreEmpty":
    "Здесь появятся факты и правила о вас, которые вы сохраните из Входящих.",
  "layer.empty": "Здесь появится то, что сохраняете вы и агенты.",
  "layer.noMatch": "Ничего не найдено по запросу «{query}»",
  "layer.isEmpty": "Раздел «{part}» пуст",
  "book.title": "Книга",
  "book.description":
    "Как ваших агентов учат пользоваться вашим мозгом: те же главы, что читают они.",
  "book.chapters": "Главы",
};
