// How each agent is doing (D85): finished work, success, rejected proposals, lessons, and whether
// failures dropped after the newest lesson. Numbers only; the server's note says it in words.
import { useT } from "../i18n/index.ts";
import { percent } from "./healthLinks.ts";
import type { AgentPerformance } from "./insightsApi.ts";

export function AgentTable({ agents }: { agents: AgentPerformance[] }) {
  const t = useT();
  if (agents.length === 0)
    return <p className="briefing-handoff">{t("briefing.noAgents")}</p>;
  const dash = t("briefing.notEnough");
  return (
    <div className="briefing-table-wrap">
      <table className="briefing-table">
        <thead>
          <tr>
            <th>{t("briefing.agent")}</th>
            <th>{t("briefing.finished")}</th>
            <th>{t("briefing.success")}</th>
            <th>{t("briefing.rejected")}</th>
            <th>{t("briefing.lessons")}</th>
            <th>{t("briefing.afterLesson")}</th>
          </tr>
        </thead>
        <tbody>
          {agents.map((a) => (
            <tr key={a.agent}>
              <td>
                <code>{a.agent}</code>
                <div className="note">{a.note}</div>
              </td>
              <td className="num">
                {a.done} / {a.claimed}
              </td>
              <td className="num">{percent(a.success_rate) ?? dash}</td>
              <td className="num">{percent(a.rejection_rate) ?? dash}</td>
              <td className="num">{a.lessons}</td>
              <td className="num">
                {percent(a.failure_rate_before_lesson) ?? dash} /{" "}
                {percent(a.failure_rate_after_lesson) ?? dash}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
