// The Keepers page (D65, D77; once "Schedules"): the heartbeat's health, and one card per Keeper with its mode (Ask
// me, On its own, Off), its schedule, its last and next run, and the jobs waiting for the
// person's Approve. sky-brain never runs a Keeper: the person's routine picks jobs up, a few times a day.
import { Alert, Badge, Button, Card, Dialog, Skeleton } from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import type { KeeperMode, Schedule } from "@sky-brain/shared/keeper-schedule";
import { JOB_LINE, keeperState, STATE_BADGE } from "../board/keepers.ts";
import {
  KeeperJobsDialog,
  KeeperJobsRow,
  type KeeperGoalsState,
  useKeeperGoals,
} from "./KeeperJobs.tsx";
import { ViewSwitch } from "../ViewSwitch.tsx";
import { keepersApi, type KeepersView, type KeeperWire } from "./keepersApi.ts";
import { formatWhen, ScheduleEditor } from "./ScheduleEditor.tsx";
import "./schedules.css";

const MODES = [
  ["ask", "Ask me"],
  ["auto", "On its own"],
  ["off", "Off"],
] as const;

const MODE_HINT: Record<KeeperMode, string> = {
  ask: "Each run waits for your Approve here. You get at most 3 alerts a day, none at night.",
  auto: "Runs without asking. It still only proposes: every change comes to you as an approval.",
  off: "Never runs, and nothing is queued for it.",
};

const ROUTINE = `Four times a day (03:05, 08:05, 13:05, 18:05): call the sky-brain tool keeper_heartbeat. For each job in "ready", claim it with claim_task, follow the book recipe its body names, and report it with report_task. If nothing is ready, stop. Never approve anything: jobs waiting for me stay waiting.`;

/** The routine runs about every 5 hours (9 overnight), so 10 hours without a check-in is stale. */
const STALE_MS = 10 * 3_600_000;

function Heartbeat({ at }: { at: string | null }) {
  const [open, setOpen] = useState(false);
  const stale = at !== null && Date.now() - +new Date(at) > STALE_MS;
  const tone = at === null ? "warning" : stale ? "danger" : "success";
  const text =
    at === null
      ? "Not set up yet"
      : stale
        ? `Last check-in ${new Date(at).toLocaleString()}: it may have stopped`
        : `Checked in ${new Date(at).toLocaleTimeString()}`;
  return (
    <Card>
      <div className="section-head">
        <h2>Heartbeat</h2>
        <Badge tone={tone}>
          {at === null ? "Never" : stale ? "Stale" : "Healthy"}
        </Badge>
      </div>
      <p className="muted">
        {text}. A routine in Claude checks in four times a day, and runs the
        jobs that are due.
      </p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Set up the heartbeat
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Set up the heartbeat"
        description="Make a scheduled task in Claude (claude.ai or Claude Code) with the sky-brain connector that runs at 03:05, 08:05, 13:05 and 18:05, and paste this as its prompt."
      >
        <pre className="routine">{ROUTINE}</pre>
        <div className="row">
          <Button onClick={() => void navigator.clipboard?.writeText(ROUTINE)}>
            Copy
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
}) {
  const { k, timeZone, run, jobs } = props;
  const goal = jobs.standing[k.keeper];
  const badge = STATE_BADGE[keeperState(goal, k.mode, k.paused)];
  const [editing, setEditing] = useState(false);
  const save = (change: {
    mode?: KeeperMode;
    schedule?: Schedule;
    paused?: boolean;
  }) => run(keepersApi.save(k.keeper, change));
  return (
    <Card className="keeper-card">
      <div className="section-head">
        <h2>{k.name}</h2>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>
      <p className="muted">{JOB_LINE[k.keeper]}</p>
      <ViewSwitch
        label={`${k.name} mode`}
        views={MODES}
        value={k.mode}
        onChange={(mode) => save({ mode })}
      />
      <p className="muted small">{MODE_HINT[k.mode]}</p>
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
            {k.schedule_text}
            {k.paused && <Badge tone="warning">Paused</Badge>}
          </span>
          <Button variant="quiet" onClick={() => setEditing(true)}>
            Edit
          </Button>
          {k.mode !== "off" && (
            <Button variant="quiet" onClick={() => save({ paused: !k.paused })}>
              {k.paused ? "Resume" : "Pause"}
            </Button>
          )}
        </div>
      )}
      <dl className="keeper-times small">
        <dt>Last run</dt>
        <dd>{k.last_run_at ? formatWhen(k.last_run_at, timeZone) : "Never"}</dd>
        <dt>Next run</dt>
        <dd>
          {k.next_run_at
            ? formatWhen(k.next_run_at, timeZone)
            : k.mode === "off" || k.paused
              ? "Not planned"
              : "When there is work"}
        </dd>
        {k.ready > 0 && (
          <>
            <dt>Ready</dt>
            <dd>{k.ready} approved, for the next check-in</dd>
          </>
        )}
      </dl>
      <KeeperJobsRow goal={goal} k={k} onOpen={jobs.setOpen} />
      {k.waiting.map((job) => (
        <div key={job.task_id} className="row waiting-job">
          <span>{job.title}</span>
          <Button onClick={() => run(keepersApi.approve(job.task_id))}>
            Approve
          </Button>
          <Button
            variant="quiet"
            onClick={() => run(keepersApi.skip(job.task_id))}
          >
            Skip
          </Button>
        </div>
      ))}
    </Card>
  );
}

export function Schedules({ goal }: { goal?: string | undefined }) {
  const jobs = useKeeperGoals(goal);
  const { reload } = jobs;
  const [view, setView] = useState<KeepersView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    (p: Promise<KeepersView>) => {
      p.then(
        (v) => {
          setError(null);
          setView(v);
          reload();
        },
        (e: Error) => setError(e.message),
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
          zone && v.time_zone !== zone ? keepersApi.timeZone(zone) : v,
        ),
    );
  }, [run]);

  if (!view) {
    return error ? (
      <Alert tone="error">{error}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  return (
    <div className="schedules">
      {error && <Alert tone="error">{error}</Alert>}
      <Heartbeat at={view.heartbeat_at} />
      {view.keepers.map((k) => (
        <KeeperCard
          key={k.keeper}
          k={k}
          timeZone={view.time_zone}
          run={run}
          jobs={jobs}
        />
      ))}
      <KeeperJobsDialog state={jobs} />
    </div>
  );
}
