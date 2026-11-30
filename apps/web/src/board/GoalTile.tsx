// A goal as a card: its summary and its documents' summaries on hover, who proposed it, its identity, a task progress bar, its state, and (for goals waiting for
// you) a checkbox to pick it for a bulk approve or reject.
import { Badge } from "panel-frame-ui";
import { type SyntheticEvent, useState } from "react";
import type { Goal, GoalDocument } from "../api.ts";
import { columnOf, isHeld, taskTotal } from "./columns.ts";
import { DOC_ICON } from "./DocList.tsx";

type Tone = "neutral" | "success" | "warning" | "danger" | "accent";

/** "po · claude.ai" for an agent signed `mcp/claude.ai/po`; "You" for a person. */
export function signer(kind: "human" | "agent", author: string): string {
  if (kind !== "agent") return "You";
  const parts = author.split("/").filter(Boolean);
  const app = parts[1] ?? parts[0] ?? "agent";
  const role = parts.length > 2 ? parts[parts.length - 1] : null;
  return role ? `${role} · ${app}` : app;
}

export const proposer = (goal: Goal): string =>
  signer(goal.author_kind, goal.author);

/** The first ~280 characters of a goal's text, cut at a word, for the hover summary. */
export function summaryOf(body: string, max = 280): string {
  const text = body.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function ago(iso: string, now: Date): string {
  const mins = Math.round((now.getTime() - Date.parse(iso)) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function stateBadge(goal: Goal): { tone: Tone; label: string } {
  if (isHeld(goal)) return { tone: "danger", label: "held" };
  if (goal.status === "draft")
    return { tone: "warning", label: "needs approval" };
  if (goal.status === "approved" && goal.awaiting_approval > 0)
    return {
      tone: "warning",
      label: `${goal.awaiting_approval} new ${goal.awaiting_approval === 1 ? "task" : "tasks"} to approve`,
    };
  if (goal.status === "cancelled")
    return { tone: "neutral", label: "rejected" };
  return columnOf(goal) === "done"
    ? { tone: "success", label: "done" }
    : { tone: "success", label: "approved" };
}

export function ProgressBar({ counts }: { counts: Goal["counts"] }) {
  const total = taskTotal(counts);
  const parts: [number, string][] = [
    [counts.done, "d"],
    [counts.in_progress, "r"],
    [counts.failed, "f"],
    [counts.blocked, "b"],
  ];
  return (
    <span className="bar" aria-hidden="true">
      {total > 0 &&
        parts.map(([c, k]) =>
          c > 0 ? (
            <i
              key={k}
              className={k}
              style={{ width: `${(100 * c) / total}%` }}
            />
          ) : null,
        )}
    </span>
  );
}

export function Avatar({ goal }: { goal: Goal }) {
  const label = proposer(goal);
  return (
    <span className={goal.author_kind === "agent" ? "av" : "av person"}>
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Header height to keep clear when the summary opens above a card. */
const TOP_CLEAR = 72;

/** The hover summary opens below its card; above only when it does not fit below but does fit above.
 * Below counts the end of the page too: a summary hanging past the page's end made the page longer
 * than the app, and a plain band showed under it once scrolled down. */
function roomAbove(e: SyntheticEvent<HTMLDivElement>): boolean {
  const wrap = e.currentTarget;
  const peek = wrap.querySelector<HTMLElement>(".gc-peek");
  if (!peek) return false;
  const card = wrap.getBoundingClientRect();
  const need = peek.offsetHeight + 8;
  const pageEnd = document.body.getBoundingClientRect().bottom;
  const below = Math.min(window.innerHeight, pageEnd) - card.bottom;
  return below < need && card.top - TOP_CLEAR >= need;
}

export function GoalTile(props: {
  goal: Goal;
  now: Date;
  open: boolean;
  onOpen: () => void;
  /** The goal's attached documents (summaries). */
  docs: GoalDocument[];
  /** The name of the identity the goal belongs to (D75), if any. */
  identity?: string | undefined;
  /** Present when the goal can be picked for a bulk action. */
  picked?: boolean;
  onPick?: (on: boolean) => void;
}) {
  const { goal } = props;
  const state = stateBadge(goal);
  const total = taskTotal(goal.counts);
  // A held document's summary is the writer's word only, so it waits for the dialog.
  const readable = props.docs.filter((d) => d.trust !== "quarantined");
  const peek = (goal.body !== "" && !isHeld(goal)) || readable.length > 0;
  const [above, setAbove] = useState(false);
  return (
    <div
      className="gc-wrap"
      onMouseEnter={peek ? (e) => setAbove(roomAbove(e)) : undefined}
      onFocus={peek ? (e) => setAbove(roomAbove(e)) : undefined}
    >
      {props.onPick && (
        <input
          type="checkbox"
          className="gc-check"
          aria-label={`Select "${goal.title}"`}
          checked={props.picked ?? false}
          onChange={(e) => props.onPick?.(e.target.checked)}
        />
      )}
      {peek && (
        <div
          className={above ? "gc-peek above" : "gc-peek"}
          role="tooltip"
          id={`peek-${goal.id}`}
        >
          {goal.body && !isHeld(goal) && <p>{summaryOf(goal.body)}</p>}
          {readable.slice(0, 3).map((d) => (
            <p key={d.entry_id} className="peek-doc">
              {DOC_ICON}
              <span>
                <strong>{d.title}</strong> {summaryOf(d.summary, 180)}
              </span>
            </p>
          ))}
          {readable.length > 3 && (
            <p className="muted">+{readable.length - 3} more documents</p>
          )}
        </div>
      )}
      <button
        type="button"
        aria-describedby={peek ? `peek-${goal.id}` : undefined}
        className={props.onPick ? "gc pickable" : "gc"}
        aria-pressed={props.open}
        onClick={props.onOpen}
      >
        <span className="t">{goal.title}</span>
        <span className="by">
          <Avatar goal={goal} />
          {proposer(goal)}
        </span>
        {isHeld(goal) && (
          <span className="why">
            Held: looks like {goal.quarantined_because}
          </span>
        )}
        <ProgressBar counts={goal.counts} />
        <span className="meta">
          <Badge tone={state.tone}>{state.label}</Badge>
          {props.identity && <Badge tone="accent">{props.identity}</Badge>}
          <Badge>
            {goal.counts.done}/{total} tasks
          </Badge>
          {props.docs.length > 0 && (
            <Badge>
              {props.docs.length} {props.docs.length === 1 ? "doc" : "docs"}
            </Badge>
          )}
          {goal.counts.failed > 0 && (
            <Badge tone="danger">{goal.counts.failed} failed</Badge>
          )}
          <span className="when">{ago(goal.created_at, props.now)}</span>
        </span>
      </button>
    </div>
  );
}
