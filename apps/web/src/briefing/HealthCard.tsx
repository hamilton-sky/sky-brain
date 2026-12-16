// The home screen's health card (D82): the brain's overall level, one chip per area, and the
// headlines of the areas that are not ok, with a way to the Briefing page. It reads only.
import { Badge, Button, Card } from "panel-frame-ui";
import { useEffect, useState } from "react";
import { useT } from "../i18n/index.ts";
import { useAgo } from "../i18n/time.ts";
import { navigate } from "../router.ts";
import { LEVEL_TONE } from "./healthLinks.ts";
import { insightsApi, type HealthReport } from "./insightsApi.ts";
import "./briefing.css";

export function HealthChips({ report }: { report: HealthReport }) {
  const t = useT();
  return (
    <ul className="health-chips">
      {report.indicators.map((i) => (
        <li key={i.area}>
          <Badge tone={LEVEL_TONE[i.level]}>{t(`health.area.${i.area}`)}</Badge>
        </li>
      ))}
    </ul>
  );
}

/** The card above the Board. Hidden while loading or when the read fails: the Board comes first. */
export function HealthCard() {
  const t = useT();
  const ago = useAgo();
  const [report, setReport] = useState<HealthReport | null>(null);
  useEffect(() => {
    let live = true;
    insightsApi.health().then(
      (r) => live && setReport(r),
      () => live && setReport(null),
    );
    return () => {
      live = false;
    };
  }, []);
  if (!report) return null;
  const notOk = report.indicators.filter((i) => i.level !== "ok");
  return (
    <Card className={`health-card health-${report.level}`}>
      <div className="section-head">
        <h2>{t("health.title")}</h2>
        <Badge tone={LEVEL_TONE[report.level]}>
          {t(`health.${report.level}`)}
        </Badge>
        <span className="health-checked">
          {t("health.checked", { when: ago(report.checked_at, Date.now()) })}
        </span>
      </div>
      <HealthChips report={report} />
      {notOk.length > 0 && (
        <ul className="health-headlines">
          {notOk.map((i) => (
            <li key={i.area}>
              <strong>{t(`health.area.${i.area}`)}</strong> {i.headline}
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="secondary"
        onClick={() => navigate({ page: "briefing" })}
      >
        {t("health.openBriefing")}
      </Button>
    </Card>
  );
}
