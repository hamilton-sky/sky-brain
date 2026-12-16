// The Briefing page (D82, D85): the day's first things, the health of each area with links to
// what a finding is about, what moved in each project, and how each agent is doing. It reads only;
// deciding stays on the Board and Approvals.
import { Alert, Badge, Button, Card, Skeleton } from "panel-frame-ui";
import { useEffect, useState } from "react";
import { useErrorText } from "../i18n/errors.ts";
import { isKey, useT } from "../i18n/index.ts";
import { useAgo } from "../i18n/time.ts";
import { navigate } from "../router.ts";
import { ViewSwitch } from "../ViewSwitch.tsx";
import { AgentTable } from "./AgentTable.tsx";
import { HealthChips } from "./HealthCard.tsx";
import { findingRoute, LEVEL_TONE } from "./healthLinks.ts";
import {
  insightsApi,
  type Briefing as BriefingData,
  type HealthIndicator,
  type HealthReport,
} from "./insightsApi.ts";
import "./briefing.css";

type Window = "1" | "7";

function Indicator({ indicator }: { indicator: HealthIndicator }) {
  const t = useT();
  return (
    <Card className="briefing-section">
      <div className="section-head">
        <h2>{t(`health.area.${indicator.area}`)}</h2>
        <Badge tone={LEVEL_TONE[indicator.level]}>
          {t(`health.${indicator.level}`)}
        </Badge>
      </div>
      {indicator.findings.length === 0 ? (
        <p>{indicator.headline}</p>
      ) : (
        <ul className="briefing-list">
          {indicator.findings.map((f) => {
            const to = findingRoute(f.refs);
            return (
              <li key={`${f.code}:${f.refs.join(",")}`} className="finding">
                <span>{f.text}</span>
                {to && (
                  <Button variant="quiet" onClick={() => navigate(to)}>
                    {t("health.open")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Projects({ data }: { data: BriefingData }) {
  const t = useT();
  const ago = useAgo();
  if (data.projects.length === 0)
    return <p className="briefing-handoff">{t("briefing.noProjects")}</p>;
  return (
    <div className="briefing-grid">
      {data.projects.map((p) => {
        const groups = [
          ["briefing.waiting", p.waiting_for_person.map((w) => w.title)],
          ["briefing.blocked", p.blocked.map((x) => x.title)],
          ["briefing.inProgress", p.in_progress.map((x) => x.title)],
          ["briefing.done", p.done.map((x) => x.title)],
        ] as const;
        return (
          <Card key={p.id} className="briefing-section">
            <h2>{p.name}</h2>
            {groups.map(([label, items]) =>
              items.length === 0 ? null : (
                <section key={label}>
                  <h3>{t(label)}</h3>
                  <ul className="briefing-list">
                    {items.map((title, i) => (
                      <li key={i}>{title}</li>
                    ))}
                  </ul>
                </section>
              ),
            )}
            {p.last_handoff && (
              <p className="briefing-handoff">
                {t("briefing.lastHandoff", {
                  author: p.last_handoff.author,
                  when: ago(p.last_handoff.at, Date.now()),
                })}
                <br />
                {t("briefing.next", { next: p.last_handoff.next })}
              </p>
            )}
          </Card>
        );
      })}
    </div>
  );
}

export function Briefing() {
  const t = useT();
  const stateLabel = (state: string) => {
    const key = `briefing.decision.${state}`;
    return isKey(key) ? t(key) : state;
  };
  const errorText = useErrorText();
  const [days, setDays] = useState<Window>("1");
  const [data, setData] = useState<BriefingData | null>(null);
  const [health, setHealth] = useState<HealthReport | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    Promise.all([
      insightsApi.briefing(Number(days)),
      insightsApi.health(),
    ]).then(
      ([b, h]) => {
        if (!live) return;
        setData(b);
        setHealth(h);
      },
      (e: unknown) => live && setError(e),
    );
    return () => {
      live = false;
    };
  }, [days]);
  if (error) return <Alert tone="error">{errorText(error)}</Alert>;
  return (
    <div className="briefing">
      <ViewSwitch
        label={t("briefing.window")}
        views={[
          ["1", t("briefing.day")],
          ["7", t("briefing.week")],
        ]}
        value={days}
        onChange={setDays}
      />
      {!data || !health ? (
        <Skeleton className="loading" />
      ) : (
        <>
          <Card className="briefing-section">
            <div className="section-head">
              <h2>{t("briefing.priorities")}</h2>
              <Badge tone={LEVEL_TONE[data.level]}>
                {t(`health.${data.level}`)}
              </Badge>
              {data.pending_approvals > 0 && (
                <Button
                  variant="quiet"
                  onClick={() => navigate({ page: "approvals" })}
                >
                  {t("briefing.approvals", { count: data.pending_approvals })}
                </Button>
              )}
            </div>
            {data.priorities.length === 0 ? (
              <p>{t("briefing.noPriorities")}</p>
            ) : (
              <ol className="briefing-list">
                {data.priorities.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ol>
            )}
          </Card>
          <section aria-label={t("briefing.health")}>
            <h2>{t("briefing.health")}</h2>
            <HealthChips report={health} />
            <div className="briefing-grid">
              {health.indicators.map((i) => (
                <Indicator key={i.area} indicator={i} />
              ))}
            </div>
          </section>
          <section aria-label={t("briefing.projects")}>
            <h2>{t("briefing.projects")}</h2>
            <Projects data={data} />
          </section>
          <section aria-label={t("briefing.agents")}>
            <h2>{t("briefing.agents")}</h2>
            <AgentTable agents={data.agents} />
          </section>
          {data.recent_decisions.length > 0 && (
            <Card className="briefing-section">
              <h2>{t("briefing.decisions")}</h2>
              <ul className="briefing-list">
                {data.recent_decisions.map((d) => (
                  <li key={d.entry_id} className="finding">
                    <span>{d.title}</span>
                    <Badge tone="neutral">{stateLabel(d.state)}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
