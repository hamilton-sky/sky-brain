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
import { ago, proposer, stateBadge } from "./GoalTile.tsx";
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
  now: Date;
  onClose: () => void;
  onChanged: () => void;
  onReject: (goals: Goal[]) => void;
  onOpenDoc: (entryId: string) => void;
  /** A Keeper's standing goal (D77): it never finishes, so no archive, send or cancel here. */
  keeper?: boolean;
}) {
  const { goal } = props;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [docs, setDocs] = useState<GoalDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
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
      (e: Error) => setError(e.message),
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
      (e: Error) => {
        setBusy(false);
        setError(e.message);
      },
    );
  };

  const held = isHeld(goal);
  const unpinned = tasks?.some((t) => !t.pinned) ?? false;
  const canApprove =
    !held &&
    (goal.status === "draft" || (goal.status === "approved" && unpinned));
  const state = stateBadge(goal);
  const keeper = props.keeper ?? false;
  const done = !keeper && isDone(goal);
  const sendToLongTerm = () =>
    act(async () => {
      const r = await api.goalAction(goal.id, "send-to-long-term");
      setSent(
        r.keeper_job?.queued === false
          ? "The Librarian already has this goal waiting on the Keepers board."
          : "The Librarian will file it: a job is on the Keepers board. When a connected Claude picks it up, you get one approval with the summary, type and notebook it proposes.",
      );
    });

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && props.onClose()}
      title={goal.title}
      className={`goal-dialog${tasksView === "diagram" ? " wide" : ""}`}
      showCloseButton
      closeButtonLabel="Close"
    >
      <p className="note">
        <Badge tone={state.tone}>{state.label}</Badge>{" "}
        {goal.author_kind === "agent"
          ? `Proposed by ${proposer(goal)}`
          : "Added by you"}{" "}
        · {ago(goal.created_at, props.now)}
      </p>
      {held && (
        <Alert tone="warning">
          Held because it looks like {goal.quarantined_because}. Read it before
          releasing.
        </Alert>
      )}
      {goal.body && <p className="body">{goal.body}</p>}
      <DocList
        docs={docs}
        busy={busy}
        onOpen={props.onOpenDoc}
        onRemove={(entryId) => act(() => api.detachDocument(goal.id, entryId))}
      />
      {tasks === null ? (
        <p className="muted small">Loading tasks…</p>
      ) : tasks.length === 0 ? (
        <p className="muted small">No tasks yet.</p>
      ) : (
        <>
          <div className="tasks-head">
            <ViewSwitch
              label="Tasks"
              value={tasksView}
              onChange={pickTasksView}
              views={[
                ["list", `Tasks (${tasks.length})`],
                ["diagram", "Diagram"],
              ]}
            />
            <CopyButton
              label="Copy goal and tasks"
              text={() => goalText(goal, tasks)}
              wide
            />
          </div>
          {tasksView === "diagram" ? (
            <TaskGraph
              tasks={tasks}
              renderTask={(t, i) => (
                <ol className="steps">
                  <Step
                    task={t}
                    index={i}
                    all={tasks}
                    busy={busy}
                    act={act}
                    defaultOpen
                  />
                </ol>
              )}
            />
          ) : (
            <ol className="steps">
              {tasks.map((t, i) => (
                <Step
                  key={t.id}
                  task={t}
                  index={i}
                  all={tasks}
                  busy={busy}
                  act={act}
                />
              ))}
            </ol>
          )}
        </>
      )}
      {goal.status === "approved" && unpinned && (
        <Alert tone="warning">
          Some tasks changed or were added after approval. They wait until you
          approve again.
        </Alert>
      )}
      {sent && <Alert tone="success">{sent}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="acts">
        {done && (
          <Button disabled={busy} onClick={sendToLongTerm}>
            Send to long-term memory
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
            {goal.archived_at ? "Unarchive" : "Archive"}
          </Button>
        )}
        {canApprove && (
          <Button
            disabled={busy}
            onClick={() => act(() => api.goalAction(goal.id, "approve"))}
          >
            Approve
          </Button>
        )}
        {held && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => act(() => api.goalAction(goal.id, "release"))}
          >
            Release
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
              {canReject(goal) ? "Reject" : "Cancel goal"}
            </Button>
          )}
      </div>
      {keeper && (
        <p className="note">
          This Keeper's jobs. Turn it on or off, or change when it runs, on{" "}
          <a
            href="/schedules"
            onClick={(e) => {
              e.preventDefault();
              navigate({ page: "schedules" });
            }}
          >
            Schedules
          </a>
          .
        </p>
      )}
      {goal.status === "draft" && (
        <p className="note">
          Approving lets your devices run these tasks. Agents can propose, never
          approve.
        </p>
      )}
    </Dialog>
  );
}
