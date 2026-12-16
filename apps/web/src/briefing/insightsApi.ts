// The home screen's reads (D82, D85): the health report and the daily briefing, for the brain the
// person has open (the workspace header). Both are reads; nothing here changes the brain.
import type { Briefing } from "@sky-brain/shared/briefing";
import type { HealthReport } from "@sky-brain/shared/health";
import { request } from "../api.ts";

export type { Briefing, AgentPerformance } from "@sky-brain/shared/briefing";
export type {
  HealthFinding,
  HealthIndicator,
  HealthLevel,
  HealthReport,
} from "@sky-brain/shared/health";

const BASE = "/api/v1/insights";

export const insightsApi = {
  health: () => request<HealthReport>("GET", `${BASE}/health`),
  briefing: (days = 1) =>
    request<Briefing>("GET", `${BASE}/briefing?days=${days}`),
};
