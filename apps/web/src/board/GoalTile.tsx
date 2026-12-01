// A goal as a card: its summary and its documents' summaries on hover, who proposed it, its identity, a task progress bar, its state, and (for goals waiting for
// you) a checkbox to pick it for a bulk approve or reject.
import { Badge } from "panel-frame-ui";
import { useEffect, useRef, useState } from "react";
import type { Goal, GoalDocument } from "../api.ts";
import { useT, type T } from "../i18n/index.ts";
import { useAgo } from "../i18n/time.ts";
import { columnOf, isHeld, taskTotal } from "./columns.ts";
import { DOC_ICON } from "./DocList.tsx";
import { GoalPeek } from "./GoalPeek.tsx";

type Tone = "neutral" | "success" | "warning" | "danger" | "accent";

/** "po · claude.ai" for an agent signed `mcp/claude.ai/po`; "You" for a person. */
export function signer(kind: "human" | "agent", author: string, t: T): string {
  if (kind !== "agent") return t("common.you");
  const parts = author.split("/").filter(Boolean);
  const app = parts[1] ?? parts[0] ?? "agent";
  const role = parts.length > 2 ? parts[parts.length - 1] : null;
  return role ? `${role} · ${app}` : app;
}

export const proposer = (goal: Goal, t: T): string =>
  signer(goal.author_kind, goal.author, t);

/** The first ~280 characters of a goal's text, cut at a word, for the hover summary. */
export function summaryOf(body: string, max = 280): string {
  const text = body.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function stateBadge(goal: Goal, t: T): { tone: Tone; label: string } {
  if (isHeld(goal)) return { tone: "danger", label: t("state.held") };
  if (goal.status === "draft")
    return { tone: "warning", label: t("state.needsApproval") };
  if (goal.status === "approved" && goal.awaiting_approval > 0)
    return {
      tone: "warning",
      label: t("state.newTasks", { count: goal.awaiting_approval }),
    };
  if (goal.status === "cancelled")
    return { tone: "neutral", label: t("state.rejected") };
  return columnOf(goal) === "done"
    ? { tone: "success", label: t("state.done") }
    : { tone: "success", label: t("state.approved") };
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
  const label = proposer(goal, useT());
  return (
    <span className={goal.author_kind === "agent" ? "av" : "av person"}>
      {label.slice(0, 1).toUpperCase()}
    </span>
  );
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
  const t = useT();
  const ago = useAgo();
  const state = stateBadge(goal, t);
  const total = taskTotal(goal.counts);
  // A held document's summary is the writer's word only, so it waits for the dialog.
  const readable = props.docs.filter((d) => d.trust !== "quarantined");
  const peek = (goal.body !== "" && !isHeld(goal)) || readable.length > 0;
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const shown = peek && (hover || focus);
  // The summary is fixed to the window, so it closes when the page or a column scrolls.
  useEffect(() => {
    if (!shown) return;
    const close = () => {
      setHover(false);
      setFocus(false);
    };
    window.addEventListener("scroll", close, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, [shown]);
  return (
    <div
      ref={wrap}
      className="gc-wrap"
      onMouseEnter={peek ? () => setHover(true) : undefined}
      onMouseLeave={peek ? () => setHover(false) : undefined}
      onFocus={peek ? () => setFocus(true) : undefined}
      onBlur={peek ? () => setFocus(false) : undefined}
    >
      {props.onPick && (
        <input
          type="checkbox"
          className="gc-check"
          aria-label={t("goal.select", { title: goal.title })}
          checked={props.picked ?? false}
          onChange={(e) => props.onPick?.(e.target.checked)}
        />
      )}
      {peek && (
        <GoalPeek id={`peek-${goal.id}`} anchor={wrap} shown={shown}>
          {goal.body && !isHeld(goal) && <p>{summaryOf(goal.body)}</p>}
          {readable.slice(0, 3).map((d) => (
            <p key={d.entry_id} className="peek-doc">
              {DOC_ICON}
              <span>
                <strong dir="auto">{d.title}</strong>{" "}
                <bdi>{summaryOf(d.summary, 180)}</bdi>
              </span>
            </p>
          ))}
          {readable.length > 3 && (
            <p className="muted">
              {t("goal.moreDocs", { count: readable.length - 3 })}
            </p>
          )}
        </GoalPeek>
      )}
      <button
        type="button"
        aria-describedby={peek ? `peek-${goal.id}` : undefined}
        className={props.onPick ? "gc pickable" : "gc"}
        aria-pressed={props.open}
        onClick={props.onOpen}
      >
        <span className="t" dir="auto">
          {goal.title}
        </span>
        <span className="by">
          <Avatar goal={goal} />
          {proposer(goal, t)}
        </span>
        {isHeld(goal) && (
          <span className="why">
            {t("goal.heldLooksLike", { why: goal.quarantined_because ?? "" })}
          </span>
        )}
        <ProgressBar counts={goal.counts} />
        <span className="meta">
          <Badge tone={state.tone}>{state.label}</Badge>
          {props.identity && <Badge tone="accent">{props.identity}</Badge>}
          <Badge>
            {t("goal.tasksDone", { done: goal.counts.done, total })}
          </Badge>
          {props.docs.length > 0 && (
            <Badge>{t("goal.docs", { count: props.docs.length })}</Badge>
          )}
          {goal.counts.failed > 0 && (
            <Badge tone="danger">
              {t("goal.failed", { count: goal.counts.failed })}
            </Badge>
          )}
          <span className="when">{ago(goal.created_at, props.now)}</span>
        </span>
      </button>
    </div>
  );
}
