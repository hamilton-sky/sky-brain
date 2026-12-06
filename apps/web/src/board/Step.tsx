// One task of a goal as the goal dialog shows it: number, title, state, what it waits on, where it
// works, a Copy button, and the person-only Release for a held text. Used by the list and by the diagram.
// In the list a task starts folded to its title line; a click on the title opens its text and
// details. A failure or a held text always shows.
import { Alert, Badge, Button } from "panel-frame-ui";
import { useId, useState } from "react";
import { api, type Task } from "../api.ts";
import { CopyButton } from "./CopyButton.tsx";
import { taskText } from "./copyText.ts";
import { useT } from "../i18n/index.ts";

export function Step(props: {
  task: Task;
  index: number;
  all: Task[];
  busy: boolean;
  act?: (run: () => Promise<unknown>) => void;
  /** Start unfolded (the diagram shows one task at a time). Default: folded. */
  defaultOpen?: boolean;
}) {
  const { act, task } = props;
  const t = useT();
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const detailsId = useId();
  const deps = task.depends_on
    .map((id) => props.all.findIndex((other) => other.id === id))
    .filter((i) => i >= 0)
    .map((i) => `#${i + 1}`);
  const where =
    task.files === null
      ? t("step.anyFile")
      : task.files.length > 0
        ? task.files.join(", ")
        : t("step.noFiles");
  const detail = [
    deps.length > 0 ? t("step.after", { list: deps.join(", ") }) : null,
    where,
    task.attempts > 0
      ? t("step.attempt", { n: task.attempts, max: task.max_attempts })
      : null,
    task.holder ? t("step.heldBy", { who: task.holder.actor }) : null,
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
            <bdi>{task.title}</bdi>
          </button>
          {task.status !== "done" && (
            <Badge>{t(`status.${task.status}`)}</Badge>
          )}
          {!task.pinned && (
            <Badge tone="warning">{t("step.notApproved")}</Badge>
          )}
        </div>
        {open && (
          <div id={detailsId} className="step-details">
            {task.body && (
              <p className="body small" dir="auto">
                {task.body}
              </p>
            )}
            <div className="sm">{detail.join(" · ")}</div>
          </div>
        )}
        {task.fail_reason && <Alert tone="error">{task.fail_reason}</Alert>}
        {task.quarantined_because && (
          <Alert tone="warning" className="row">
            <span>{t("step.held", { why: task.quarantined_because })}</span>
            {act && (
              <Button
                variant="secondary"
                className="small-button"
                disabled={props.busy}
                onClick={() => act(() => api.releaseTaskText(task.id))}
              >
                {t("goal.release")}
              </Button>
            )}
          </Alert>
        )}
      </div>
      <CopyButton
        label={t("step.copy", { n: props.index + 1 })}
        text={() => taskText(task, props.index, props.all)}
      />
    </li>
  );
}
