// The Keepers' jobs on their own page (D77). Each Keeper's jobs are tasks under its standing goal
// in the built-in Keepers project (D60), which the Board does not list. Here each Keeper card
// shows a jobs line and a "Jobs" button that opens the standing goal's job list.
import { Button } from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import type { KeeperSlug } from "@sky-brain/shared/keeper-schedule";
import { api, type Goal } from "../api.ts";
import { useT, type T } from "../i18n/index.ts";
import { navigate } from "../router.ts";
import { GoalPanel } from "../board/GoalPanel.tsx";
import { isKeepersProject, keeperGoals } from "../board/keepers.ts";
import type { KeeperWire } from "./keepersApi.ts";

export interface KeeperGoalsState {
  standing: Partial<Record<KeeperSlug, Goal>>;
  open: string | null;
  setOpen: (id: string | null) => void;
  reload: () => void;
}

/** The Keepers project's standing goals, refreshed with the page. */
export function useKeeperGoals(
  openGoal?: string,
  onOpened?: () => void,
): KeeperGoalsState {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const reload = useCallback(() => {
    api
      .projects()
      .then((ps) => {
        const p = ps.find(isKeepersProject);
        return p ? api.goals(p.id).then((r) => r.goals) : [];
      })
      .then(setGoals, () => undefined); // The cards still work without the job counts.
  }, []);
  useEffect(reload, [reload]);
  const standing = keeperGoals(goals).standing;
  const opened =
    openGoal !== undefined &&
    Object.values(standing).some((goal) => goal?.id === openGoal);
  useEffect(() => {
    if (opened) onOpened?.();
  }, [opened, onOpened]);
  return { standing, open: opened ? openGoal : open, setOpen, reload };
}

function jobsLine(goal: Goal, k: KeeperWire, t: T): string {
  const waiting = k.waiting.length;
  const c = goal.counts;
  return [
    waiting > 0 && t("jobs.waiting", { count: waiting }),
    c.pending - waiting > 0 && t("jobs.queued", { count: c.pending - waiting }),
    c.in_progress > 0 && t("jobs.running", { count: c.in_progress }),
    t("jobs.done", { count: c.done }),
    c.failed > 0 && t("jobs.failed", { count: c.failed }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Jobs  1 running · 12 done" and the button that opens the list. */
export function KeeperJobsRow(props: {
  goal: Goal | undefined;
  k: KeeperWire;
  onOpen: (id: string) => void;
}) {
  const { goal } = props;
  const t = useT();
  if (!goal) return null;
  return (
    <div className="row keeper-jobs">
      <span className="small">
        <span className="muted">{t("jobs.title")}</span>{" "}
        {jobsLine(goal, props.k, t)}
      </span>
      <Button variant="secondary" onClick={() => props.onOpen(goal.id)}>
        {t("jobs.title")}
      </Button>
    </div>
  );
}

/** The opened Keeper's job list, as the Board's goal dialog without archive, send or cancel. */
export function KeeperJobsDialog({
  state,
  canWrite,
}: {
  state: KeeperGoalsState;
  canWrite: boolean;
}) {
  const goal = Object.values(state.standing).find((g) => g?.id === state.open);
  if (!goal) return null;
  const close = () => {
    state.setOpen(null);
    navigate({ page: "schedules" }, true);
  };
  return (
    <GoalPanel
      key={goal.id}
      goal={goal}
      now={new Date()}
      onClose={close}
      onChanged={state.reload}
      onReject={(gs) => {
        void Promise.all(gs.map((g) => api.goalAction(g.id, "cancel"))).then(
          state.reload,
        );
      }}
      onOpenDoc={(entryId) => navigate({ page: "doc", entryId })}
      keeper
      canWrite={canWrite}
    />
  );
}
