// The Keepers page groups schedule and mode controls, waiting jobs and the heartbeat.
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  Skeleton,
  useLocale,
} from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import type { KeeperMode, Schedule } from "@sky-brain/shared/keeper-schedule";
import { keeperState, STATE_TONE } from "../board/keepers.ts";
import { useErrorText } from "../i18n/errors.ts";
import { useT } from "../i18n/index.ts";
import { roleName } from "../i18n/names.ts";
import { useDateTime } from "../i18n/time.ts";
import {
  KeeperJobsDialog,
  KeeperJobsRow,
  type KeeperGoalsState,
  useKeeperGoals,
} from "./KeeperJobs.tsx";
import { matchesSearch, SearchTabs } from "../SearchTabs.tsx";
import { ViewSwitch } from "../ViewSwitch.tsx";
import { keepersApi, type KeepersView, type KeeperWire } from "./keepersApi.ts";
import { ScheduleEditor } from "./ScheduleEditor.tsx";
import { formatWhen, scheduleText } from "./scheduleText.ts";
import "./schedules.css";

const MODES: KeeperMode[] = ["ask", "auto", "off"];
type KeepersTab = "keepers" | "waiting" | "heartbeat";

/** An agent reads this, so it stays English in every language. */
const ROUTINE = `Four times a day (03:05, 08:05, 13:05, 18:05): call the sky-brain tool keeper_heartbeat. For each job in "ready", claim it with claim_task, follow the book recipe its body names, and report it with report_task. If nothing is ready, stop. Never approve anything: jobs waiting for me stay waiting.`;

/** The routine runs about every 5 hours (9 overnight), so 10 hours without a check-in is stale. */
const STALE_MS = 10 * 3_600_000;

function Heartbeat({ at }: { at: string | null }) {
  const t = useT();
  const dateTime = useDateTime();
  const [open, setOpen] = useState(false);
  const stale = at !== null && Date.now() - +new Date(at) > STALE_MS;
  const tone = at === null ? "warning" : stale ? "danger" : "success";
  const status =
    at === null
      ? t("keepers.notSetUp")
      : stale
        ? t("keepers.staleSince", { when: dateTime(at) })
        : t("keepers.checkedIn", {
            when: dateTime(at, { timeStyle: "short" }),
          });
  return (
    <Card>
      <div className="section-head">
        <h2>{t("keepers.heartbeat")}</h2>
        <Badge tone={tone}>
          {t(
            at === null
              ? "keepers.never"
              : stale
                ? "keepers.stale"
                : "keepers.healthy",
          )}
        </Badge>
      </div>
      <p className="muted">{t("keepers.heartbeatAbout", { status })}</p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t("keepers.setUp")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t("keepers.setUp")}
        description={t("keepers.setUpBody")}
      >
        <pre className="routine" dir="ltr">
          {ROUTINE}
        </pre>
        <div className="row">
          <Button onClick={() => void navigator.clipboard?.writeText(ROUTINE)}>
            {t("keepers.copy")}
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}

function KeeperCard(props: {
  k: KeeperWire;
  timeZone: string;
  run: (p: Promise<KeepersView>) => void;
  jobs: KeeperGoalsState;
  canWrite: boolean;
}) {
  const { k, timeZone, run, jobs, canWrite } = props;
  const t = useT();
  const { language } = useLocale();
  const goal = jobs.standing[k.keeper];
  const state = keeperState(goal, k.mode, k.paused);
  const name = roleName(k.keeper, k.name, t);
  const when = (iso: string) => formatWhen(iso, timeZone, language);
  const [editing, setEditing] = useState(false);
  const save = (change: {
    mode?: KeeperMode;
    schedule?: Schedule;
    paused?: boolean;
  }) => run(keepersApi.save(k.keeper, change));
  return (
    <Card className="keeper-card">
      <div className="section-head">
        <h2>{name}</h2>
        <Badge tone={STATE_TONE[state]}>{t(`keeperState.${state}`)}</Badge>
      </div>
      <p className="muted">{t(`keeper.${k.keeper}.job`)}</p>
      {canWrite ? (
        <ViewSwitch
          label={t("keepers.modeLabel", { name })}
          views={MODES.map((m) => [m, t(`keepers.mode.${m}`)])}
          value={k.mode}
          onChange={(mode) => save({ mode })}
        />
      ) : (
        <p>{t(`keepers.mode.${k.mode}`)}</p>
      )}
      <p className="muted small">{t(`keepers.modeHint.${k.mode}`)}</p>
      {editing ? (
        <ScheduleEditor
          schedule={k.schedule}
          timeZone={timeZone}
          onSave={(schedule) => {
            setEditing(false);
            save({ schedule });
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="row">
          <span>
            {scheduleText(k.schedule, t, language)}
            {k.paused && (
              <Badge tone="warning">{t("keeperState.paused")}</Badge>
            )}
          </span>
          {canWrite && (
            <Button variant="quiet" onClick={() => setEditing(true)}>
              {t("keepers.edit")}
            </Button>
          )}
          {canWrite && k.mode !== "off" && (
            <Button variant="quiet" onClick={() => save({ paused: !k.paused })}>
              {t(k.paused ? "keepers.resume" : "keepers.pause")}
            </Button>
          )}
        </div>
      )}
      <dl className="keeper-times small">
        <dt>{t("keepers.lastRun")}</dt>
        <dd>{k.last_run_at ? when(k.last_run_at) : t("keepers.never")}</dd>
        <dt>{t("keepers.nextRun")}</dt>
        <dd>
          {k.next_run_at
            ? when(k.next_run_at)
            : t(
                k.mode === "off" || k.paused
                  ? "keepers.notPlanned"
                  : "keepers.whenWork",
              )}
        </dd>
        {k.ready > 0 && (
          <>
            <dt>{t("keepers.ready")}</dt>
            <dd>{t("keepers.readyCount", { count: k.ready })}</dd>
          </>
        )}
      </dl>
      <KeeperJobsRow goal={goal} k={k} onOpen={jobs.setOpen} />
    </Card>
  );
}

function WaitingJobs({
  keepers,
  query,
  run,
  canWrite,
}: {
  keepers: KeeperWire[];
  query: string;
  run: (p: Promise<KeepersView>) => void;
  canWrite: boolean;
}) {
  const t = useT();
  const waiting = keepers.flatMap((keeper) => {
    const name = roleName(keeper.keeper, keeper.name, t);
    const jobs = keeper.waiting.filter((job) =>
      matchesSearch(query, name, job.title),
    );
    return jobs.length ? [{ keeper: keeper.keeper, name, jobs }] : [];
  });
  if (!keepers.some((keeper) => keeper.waiting.length)) {
    return <p className="muted">{t("keepers.waitingEmpty")}</p>;
  }
  if (!waiting.length) return <p className="muted">{t("keepers.noMatches")}</p>;
  return (
    <div className="keeper-grid">
      {waiting.map(({ keeper, name, jobs }) => (
        <Card key={keeper} className="keeper-card">
          <h2>{name}</h2>
          {jobs.map((job) => (
            <div key={job.task_id} className="row waiting-job">
              <span dir="auto">{job.title}</span>
              {canWrite && (
                <>
                  <Button onClick={() => run(keepersApi.approve(job.task_id))}>
                    {t("keepers.approve")}
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => run(keepersApi.skip(job.task_id))}
                  >
                    {t("keepers.skip")}
                  </Button>
                </>
              )}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}

export function Schedules({
  goal,
  onOpened,
  canWrite,
}: {
  goal?: string;
  onOpened: () => void;
  canWrite: boolean;
}) {
  const t = useT();
  const { language } = useLocale();
  const [tab, setTab] = useState<KeepersTab>("keepers");
  const [queries, setQueries] = useState<Partial<Record<KeepersTab, string>>>(
    {},
  );
  const query = queries[tab] ?? "";
  const jobs = useKeeperGoals(goal, onOpened);
  const { reload } = jobs;
  const [view, setView] = useState<KeepersView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const errorText = useErrorText();
  const run = useCallback(
    (p: Promise<KeepersView>) => {
      p.then(
        (v) => {
          setError(null);
          setView(v);
          reload();
        },
        (e: unknown) => setError(e),
      );
    },
    [reload],
  );

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    run(
      keepersApi
        .view()
        .then((v) =>
          canWrite && zone && v.time_zone !== zone
            ? keepersApi.timeZone(zone)
            : v,
        ),
    );
  }, [canWrite, run]);

  if (!view) {
    return error != null ? (
      <Alert tone="error">{errorText(error)}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  const shownKeepers = view.keepers.filter((keeper) =>
    matchesSearch(
      query,
      roleName(keeper.keeper, keeper.name, t),
      t(`keeper.${keeper.keeper}.job`),
      t(
        `keeperState.${keeperState(jobs.standing[keeper.keeper], keeper.mode, keeper.paused)}`,
      ),
      t(`keepers.mode.${keeper.mode}`),
      scheduleText(keeper.schedule, t, language),
    ),
  );
  return (
    <div className="schedules">
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      <SearchTabs
        tabs={[
          ["keepers", t("nav.keepers")],
          ["waiting", t("keepers.waitingTab")],
          ["heartbeat", t("keepers.heartbeat")],
        ]}
        value={tab}
        onChange={setTab}
        tabLabel={t("nav.keepers")}
        searchLabel={t(
          tab === "waiting" ? "keepers.searchJobs" : "keepers.searchKeepers",
        )}
        query={query}
        onQueryChange={(value) =>
          setQueries((current) => ({ ...current, [tab]: value }))
        }
        searchable={tab !== "heartbeat"}
      >
        {tab === "heartbeat" ? (
          <Heartbeat at={view.heartbeat_at} />
        ) : tab === "waiting" ? (
          <WaitingJobs
            keepers={view.keepers}
            query={query}
            run={run}
            canWrite={canWrite}
          />
        ) : shownKeepers.length ? (
          <div className="keeper-grid">
            {shownKeepers.map((k) => (
              <KeeperCard
                key={k.keeper}
                k={k}
                timeZone={view.time_zone}
                run={run}
                jobs={jobs}
                canWrite={canWrite}
              />
            ))}
          </div>
        ) : (
          <p className="muted">
            {t(view.keepers.length ? "keepers.noMatches" : "keepers.empty")}
          </p>
        )}
      </SearchTabs>
      <KeeperJobsDialog state={jobs} canWrite={canWrite} />
    </div>
  );
}
