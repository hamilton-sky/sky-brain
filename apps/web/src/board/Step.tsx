// One task of a goal as the goal dialog shows it: number, title, state, what it waits on, where it
// works, a Copy button, and the person-only Release for a held text. Used by the list and by the diagram.
// In the list a task starts folded to its title line; a click on the title opens its text and
// details. A failure or a held text always shows.
import { Alert, Badge, Button } from "panel-frame-ui";
import { useId, useState } from "react";
import { api, type Task } from "../api.ts";
import { CopyButton } from "./CopyButton.tsx";
import { taskText } from "./copyText.ts";
import { STEP_LABEL } from "./stepLabel.ts";

export function Step(props: {
  task: Task;
  index: number;
  all: Task[];
  busy: boolean;
  act: (run: () => Promise<unknown>) => void;
  /** Start unfolded (the diagram shows one task at a time). Default: folded. */
  defaultOpen?: boolean;
}) {
  const { task } = props;
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const detailsId = useId();
  const deps = task.depends_on
    .map((id) => props.all.findIndex((t) => t.id === id))
    .filter((i) => i >= 0)
    .map((i) => `#${i + 1}`);
  const where =
    task.files === null
      ? "any file"
      : task.files.length > 0
        ? task.files.join(", ")
        : "no files";
  const detail = [
    deps.length > 0 ? `after ${deps.join(", ")}` : null,
    where,
    task.attempts > 0
      ? `attempt ${task.attempts} of ${task.max_attempts}`
      : null,
    task.holder ? `held by ${task.holder.actor}` : null,
  ].filter(Boolean);
  return (
    <li className={`step ${task.status}${open ? " open" : ""}`}>
      <span className="num">
        {task.status === "done" ? "✓" : String(props.index + 1)}
      </span>
      <div>
        <div className="st">
          <button
            type="button"
            className="step-toggle"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="chev" aria-hidden="true">
              ▸
            </span>
            {task.title}
          </button>
          {task.status !== "done" && <Badge>{STEP_LABEL[task.status]}</Badge>}
          {!task.pinned && <Badge tone="warning">not approved</Badge>}
        </div>
        {open && (
          <div id={detailsId} className="step-details">
            {task.body && <p className="body small">{task.body}</p>}
            <div className="sm">{detail.join(" · ")}</div>
          </div>
        )}
        {task.fail_reason && <Alert tone="error">{task.fail_reason}</Alert>}
        {task.quarantined_because && (
          <Alert tone="warning" className="row">
            <span>Held: {task.quarantined_because}.</span>
            <Button
              variant="secondary"
              className="small-button"
              disabled={props.busy}
              onClick={() => props.act(() => api.releaseTaskText(task.id))}
            >
              Release
            </Button>
          </Alert>
        )}
      </div>
      <CopyButton
        label={`Copy task ${props.index + 1}`}
        text={() => taskText(task, props.index, props.all)}
      />
    </li>
  );
}
