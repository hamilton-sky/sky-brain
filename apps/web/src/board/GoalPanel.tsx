// One goal opened as a dialog over the board: what it is for, its documents, its tasks in order,
// and the person-only actions: approve, release a held text, reject (cancel), and for a done
// goal archive or send to Long-term memory, where the Librarian proposes how to file it (D60).
// A Keeper's standing goal shows its jobs only (D77).
import { Alert, Badge, Button, Dialog } from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import { api, type Goal, type GoalDocument, type Task } from "../api.ts";
import { navigate } from "../router.ts";
import { ViewSwitch } from "../ViewSwitch.tsx";
import { canReject, isDone, isHeld } from "./columns.ts";
import { CopyButton } from "./CopyButton.tsx";
import { goalText } from "./copyText.ts";
import { DocList } from "./DocList.tsx";
import { useT } from "../i18n/index.ts";
import { useErrorText } from "../i18n/errors.ts";
import { useAgo } from "../i18n/time.ts";
import { proposer, stateBadge } from "./GoalTile.tsx";
import { Step } from "./Step.tsx";
import { TaskGraph } from "./TaskGraph.tsx";

const TASKS_VIEW_KEY = "sky-brain.tasks-view";
type TasksView = "list" | "diagram";

function rememberedTasksView(): TasksView {
  try {
    return localStorage.getItem(TASKS_VIEW_KEY) === "diagram"
      ? "diagram"
      : "list";
  } catch {
    return "list";
  }
}

export function GoalPanel(props: {
  goal: Goal;
  canWrite: boolean;
  now: Date;
  onClose: () => void;
  onChanged: () => void;
  onReject: (goals: Goal[]) => void;
  onOpenDoc: (entryId: string) => void;
  /** A Keeper's standing goal (D77): it never finishes, so no archive, send or cancel here. */
  keeper?: boolean;
}) {
  const { goal, canWrite } = props;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [docs, setDocs] = useState<GoalDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState<"queued" | "already" | null>(null);
  const t = useT();
  const ago = useAgo();
  const errorText = useErrorText();
  const [tasksView, setTasksView] = useState<TasksView>(rememberedTasksView);
  const pickTasksView = (v: TasksView) => {
    setTasksView(v);
    try {
      localStorage.setItem(TASKS_VIEW_KEY, v);
    } catch {
      // Private windows may refuse storage; the view still switches.
    }
  };

  const loadTasks = useCallback(() => {
    api.goal(goal.id).then(
      (r) => {
        setTasks(r.tasks);
        setDocs(r.documents);
      },
      (e: unknown) => setError(e),
    );
  }, [goal.id]);
  // The board polls; a fresh goal object means its tasks may have moved too.
  useEffect(loadTasks, [loadTasks, goal]);

  const act = (run: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    run().then(
      () => {
        setBusy(false);
        props.onChanged();
        loadTasks();
      },
      (e: unknown) => {
        setBusy(false);
        setError(e);
      },
    );
  };

  const held = isHeld(goal);
  const unpinned = tasks?.some((task) => !task.pinned) ?? false;
  const canApprove =
    !held &&
    (goal.status === "draft" || (goal.status === "approved" && unpinned));
  const state = stateBadge(goal, t);
  const keeper = props.keeper ?? false;
  const done = !keeper && isDone(goal);
  const sendToLongTerm = () =>
    act(async () => {
      const r = await api.goalAction(goal.id, "send-to-long-term");
      setSent(r.keeper_job?.queued === false ? "already" : "queued");
    });

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title={goal.title}
      className={`goal-dialog${tasksView === "diagram" ? " wide" : ""}`}
      showCloseButton
      closeButtonLabel={t("common.close")}
    >
      <p className="note">
        <Badge tone={state.tone}>{state.label}</Badge>{" "}
        {goal.author_kind === "agent"
          ? t("goal.proposedBy", { who: proposer(goal, t) })
          : t("goal.addedByYou")}{" "}
        · {ago(goal.created_at, props.now)}
      </p>
      {held && (
        <Alert tone="warning">
          {t("goal.heldBecause", { why: goal.quarantined_because ?? "" })}
        </Alert>
      )}
      {goal.body && (
        <p className="body" dir="auto">
          {goal.body}
        </p>
      )}
      <DocList
        docs={docs}
        busy={busy}
        onOpen={props.onOpenDoc}
        onRemove={
          canWrite
            ? (entryId) => act(() => api.detachDocument(goal.id, entryId))
            : undefined
        }
      />
      {tasks === null ? (
        <p className="muted small">{t("goal.loadingTasks")}</p>
      ) : tasks.length === 0 ? (
        <p className="muted small">{t("goal.noTasks")}</p>
      ) : (
        <>
          <div className="tasks-head">
            <ViewSwitch
              label={t("goal.tasksLabel")}
              value={tasksView}
              onChange={pickTasksView}
              views={[
                ["list", t("goal.tasksCount", { count: tasks.length })],
                ["diagram", t("goal.diagram")],
              ]}
            />
            <CopyButton
              label={t("goal.copyAll")}
              text={() => goalText(goal, tasks)}
              wide
            />
          </div>
          {tasksView === "diagram" ? (
            <TaskGraph
              tasks={tasks}
              renderTask={(task, i) => (
                <ol className="steps">
                  <Step
                    task={task}
                    index={i}
                    all={tasks}
                    busy={busy}
                    act={canWrite ? act : undefined}
                    defaultOpen
                  />
                </ol>
              )}
            />
          ) : (
            <ol className="steps">
              {tasks.map((task, i) => (
                <Step
                  key={task.id}
                  task={task}
                  index={i}
                  all={tasks}
                  busy={busy}
                  act={canWrite ? act : undefined}
                />
              ))}
            </ol>
          )}
        </>
      )}
      {goal.status === "approved" && unpinned && (
        <Alert tone="warning">{t("goal.changedAfterApproval")}</Alert>
      )}
      {sent && (
        <Alert tone="success">
          {t(
            sent === "already" ? "goal.librarianQueued" : "goal.librarianFiles",
          )}
        </Alert>
      )}
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {canWrite && (
        <div className="acts">
          {done && (
            <Button disabled={busy} onClick={sendToLongTerm}>
              {t("goal.sendToLongTerm")}
            </Button>
          )}
          {done && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                act(() =>
                  api.goalAction(
                    goal.id,
                    goal.archived_at ? "unarchive" : "archive",
                  ),
                )
              }
            >
              {t(goal.archived_at ? "goal.unarchive" : "goal.archive")}
            </Button>
          )}
          {canApprove && (
            <Button
              disabled={busy}
              onClick={() => act(() => api.goalAction(goal.id, "approve"))}
            >
              {t("goal.approve")}
            </Button>
          )}
          {held && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => act(() => api.goalAction(goal.id, "release"))}
            >
              {t("goal.release")}
            </Button>
          )}
          {goal.status !== "cancelled" &&
            !done &&
            !(keeper && goal.status === "approved") && (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => props.onReject([goal])}
              >
                {t(canReject(goal) ? "goal.reject" : "goal.cancel")}
              </Button>
            )}
        </div>
      )}
      {keeper && (
        <p className="note">
          {t("goal.keeperNote")}{" "}
          <a
            href="/schedules"
            onClick={(e) => {
              e.preventDefault();
              navigate({ page: "schedules" });
            }}
          >
            {t("nav.keepers")}
          </a>
          .
        </p>
      )}
      {goal.status === "draft" && <p className="note">{t("goal.draftNote")}</p>}
    </Dialog>
  );
}
