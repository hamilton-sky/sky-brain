import type { MessageCatalog } from "panel-frame-ui";
import type { CommonKey } from "../en/index.ts";

export const common: MessageCatalog<CommonKey> = {
  "common.cancel": "Отмена",
  "common.save": "Сохранить",
  "common.create": "Создать",
  "common.rename": "Переименовать",
  "common.close": "Закрыть",
  "common.name": "Название",
  "common.all": "Все",
  "common.you": "Вы",
  "common.quickAdd": "Быстро добавить",
  "common.loading": "Загрузка",
  "error.not_found": "Не найдено или нет доступа.",
  "error.rate_limited":
    "Слишком много запросов. Подождите немного и попробуйте снова.",
  "error.too_large": "Слишком длинный текст.",
  "error.secret_detected":
    "Похоже на секрет (ключ или пароль), поэтому это не сохранено.",
  "error.humans_only": "Это может сделать только человек.",
  "error.role_cannot_write":
    "В этом рабочем пространстве у вас только просмотр.",
  "error.unauthenticated": "Вы вышли из системы. Войдите снова.",
  "error.invalid_state":
    "Пока вы смотрели, что-то изменилось. Обновите страницу.",
  "error.invalid_request": "Что-то в запросе не так.",
  "error.internal": "На сервере что-то пошло не так.",
  "error.network": "Не удалось связаться с sky-brain. Проверьте подключение.",
  "error.push_off": "Уведомления ещё не настроены.",
  "error.goal_cancelled": "Цель отменена.",
};
