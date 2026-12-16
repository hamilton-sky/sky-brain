import type { MessageCatalog } from "panel-frame-ui";
import type { ApprovalsKey } from "../en/index.ts";

export const approvals: MessageCatalog<ApprovalsKey> = {
  "approval.proposalDetails": "Подробности предложения",
  "approval.repeated": "Совпадающих запросов ({count})",
  "approval.conflict": "Противоречит утверждённому решению",
  "approval.previous": "Предыдущий текст",
  "approval.proposed": "Предложенный текст",
  "approval.removed": "Удалённый текст",
  "approval.added": "Добавленный текст",
  "approval.wholeRequest":
    "Эти кнопки применяются ко всем элементам запроса ({count}).",
  "approval.backToChat": "Можно вернуться в чат: агент увидит ответ.",
  "approval.pick": "Выберите что-нибудь",
  "approval.approveAll": {
    one: "Одобрить {count} пункт",
    few: "Одобрить все {count} пункта",
    many: "Одобрить все {count} пунктов",
    other: "Одобрить все {count} пункта",
  },
  "approval.rejectItems": {
    one: "Отклонить {count} пункт",
    few: "Отклонить {count} пункта",
    many: "Отклонить {count} пунктов",
    other: "Отклонить {count} пункта",
  },
  "approval.approveN": "Одобрить ({count})",
  "approval.rejectN": "Отклонить ({count})",
  "approval.approveReject": "Одобрить {approve}, отклонить {reject}",
  "approval.sendFailed":
    "Не удалось отправить {failed} из {total} (истёк срок или что-то изменилось). Остальное готово.",
  "approval.allLabel": "Одобрить всё",
  "approval.waiting": {
    one: "{count} запрос ждёт",
    few: "{count} запроса ждут",
    many: "{count} запросов ждут",
    other: "{count} запроса ждут",
  },
  "approval.untick":
    "Снимите отметку с того, что не нужно: оно останется как есть.",
  "approval.sending": "Отправка…",
  "approval.none": "Ничего не ждёт",
  "approval.noneHint":
    "Когда агент попросит вас что-то одобрить, это появится здесь.",
  "approval.status.pending": "Ждёт вас",
  "approval.status.approved": "Готово",
  "approval.status.rejected": "Отклонено",
  "approval.status.expired": "Срок истёк: попросите агента снова",
  "approval.status.superseded":
    "С момента запроса что-то изменилось: ничего не применено",
  "approval.outcome.approved": "Одобрено",
  "approval.outcome.rejected": "Отклонено",
  "approval.outcome.skipped": "Оставлено как было",
  "approval.outcome.archived": "В архиве",
  "approval.outcome.keptOnBoard": "Оставлено на доске",
  "approval.already.approved": "Уже одобрено",
  "approval.already.rejected": "Уже отклонено",
  "approval.already.skipped": "Уже оставлено как было",
  "approval.already.archived": "Уже в архиве",
  "approval.already.keptOnBoard": "Уже оставлено на доске",
  "approval.target.core": "Кто вы; писать сюда можете только вы",
  "approval.target.long": "Долговременная память: то, что остаётся",
  "approval.target.short": "Входящие: остаётся здесь и угасает",
  "approval.approveItem": "Одобрить «{title}»",
  "approval.kind.archive": "Архив",
  "approval.kind.goal": "Цель",
  "approval.kind.keeper": "Хранитель",
  "approval.kind.memory": "Память",
  "approval.inPart": "в разделе «{part}»",
  "approval.changed": "изменилось после запроса",
  "approval.saveTo": "Сохранить в",
  "approval.retype": "Уже сохранено: здесь просят только сменить тип памяти.",
  "approval.file":
    "Уже сохранено: здесь просят сохранить это ещё и в выбранном разделе.",
  "approval.rejectArchive": "Останется на доске как есть.",
  "approval.rejectGoal": "Цель будет отменена.",
  "approval.rejectKeeper": "Хранитель останется как есть.",
  "approval.rejectKept": "Останется на месте и сохранённым.",
  "approval.rejectNote":
    "Заметка будет отклонена, агенты перестанут её видеть.",
  "approval.undoReject": "Отменить отклонение",
  "approval.askedBy": "Запрос от {who}",
  "approval.expiresIn": {
    one: "истекает через {count} мин",
    other: "истекает через {count} мин",
  },
  "approval.archiveNote":
    "Эти цели выполнены и сохранены в долговременной памяти. «Да» убирает каждую отмеченную цель с доски; «Вернуть из архива» возвращает её.",
  "approval.elsewhere":
    "Вы уже решили это на доске, поэтому здесь одобрять нечего.",
  "approval.selectAll": "Выбрать все",
  "approval.rejectAll": "Отклонить все",
  "approval.leftAs": {
    one: "{count} оставлен как есть",
    few: "{count} оставлены как есть",
    many: "{count} оставлено как есть",
    other: "{count} оставлено как есть",
  },
  "notify.title": "Сообщать, когда агент спрашивает",
  "notify.on": "Включить",
  "notify.off": "Выключить",
  "notify.onHint":
    "Включено в этом браузере. В уведомлении сказано только, что что-то ждёт; на компьютере можно одобрить прямо из уведомления.",
  "notify.offHint":
    "Получайте уведомление на этом устройстве, когда агент просит одобрения. Содержание пункта в нём никогда не показывается.",
  "notify.blocked":
    "Этот браузер блокирует уведомления от sky-brain. Разрешите их в настройках сайта и обновите страницу.",
  "notify.ios":
    "На iPhone и iPad: нажмите «Поделиться», затем «На экран „Домой“» и откройте sky-brain оттуда, чтобы включить уведомления.",
  "notify.unsupported":
    "Этот браузер не получает уведомления. Попробуйте Chrome, Edge, Firefox или Safari.",
};
