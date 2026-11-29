// The Schedules page's routes (D64): read the Keepers, change one (people only), set the time
// zone, and Approve or Skip a waiting job. Every answer is the whole page view again.
import type {
  KeeperSettingsUpdate,
  KeeperSlug,
} from "@sky-brain/shared/keeper-schedule";
import type { KeepersView } from "@sky-brain/shared/keepers";
import { request } from "../api.ts";

export type { KeepersView, KeeperWire } from "@sky-brain/shared/keepers";

const BASE = "/api/v1/keepers";

export const keepersApi = {
  view: () => request<KeepersView>("GET", BASE),
  save: (keeper: KeeperSlug, change: KeeperSettingsUpdate) =>
    request<KeepersView>("POST", `${BASE}/${keeper}`, change),
  timeZone: (time_zone: string) =>
    request<KeepersView>("POST", `${BASE}/time-zone`, { time_zone }),
  approve: (taskId: string) =>
    request<KeepersView>(
      "POST",
      `${BASE}/jobs/${encodeURIComponent(taskId)}/approve`,
    ),
  skip: (taskId: string) =>
    request<KeepersView>(
      "POST",
      `${BASE}/jobs/${encodeURIComponent(taskId)}/skip`,
    ),
};
