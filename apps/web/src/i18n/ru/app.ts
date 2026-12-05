import type { MessageCatalog } from "panel-frame-ui";
import type { AppKey } from "../en/index.ts";

export const app: MessageCatalog<AppKey> = {
  "app.signInTitle": "Войдите, чтобы увидеть доску",
  "app.signInBody":
    "Цели и задачи, которые предлагают ваши агенты, ждут здесь вашего одобрения.",
  "app.signIn": "Войти",
  "page.approval.title": "Агент спрашивает",
  "page.approval.description":
    "Здесь ровно то, что изменится. Одобрить это можете только вы.",
  "page.approvals.description":
    "Всё, что агенты просили вас одобрить, в одном месте.",
  "page.keepers.description":
    "Хранители заботятся о вашем мозге: когда каждый запускается, спрашивает ли он сначала и какие у него задания.",
  "page.board.description":
    "Здесь ждёт то, что предлагают агенты. Одобряете только вы. Просмотрите список на сегодня или все цели.",
  "page.agents.title": "Роли и подключённые приложения",
  "page.agents.description":
    "Назовите роли своих агентов и выберите, в каких ролях действует каждое приложение.",
  "project.label": "Проект",
  "project.rename": "Изменить проект",
  "project.new": "Новый проект",
  "project.none": "Проектов пока нет",
  "project.noneHint": "Создайте проект, чтобы начать доску.",
  "project.workspace": "Рабочее пространство",
  "project.identity": "Идентичность",
  "project.allIdentities": "Все идентичности",
  "project.noIdentity": "Без идентичности (общий)",
  "project.noneForIdentity": "У этой идентичности пока нет проектов",
  "project.keepersBoard": "Доска Хранителей",
  "project.allProjects": "Все проекты",
};
