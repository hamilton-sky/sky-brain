// Today: a short digest of what changed, then at most ten goals waiting for you, the
// longest-waiting first, each approvable or rejectable in one tap, or all at once.
import { Badge, Button, EmptyState } from "panel-frame-ui";
import type { Goal, GoalDocument } from "../api.ts";
import { BulkBar } from "./BulkBar.tsx";
import { canBulkApprove, digest, isHeld, taskTotal } from "./columns.ts";
import { DOC_ICON } from "./DocList.tsx";
import { useT } from "../i18n/index.ts";
import { useAgo } from "../i18n/time.ts";
import { Avatar, ProgressBar, proposer } from "./GoalTile.tsx";

interface DigestProps {
  goals: Goal[];
  canWrite: boolean;
  docs: Record<string, GoalDocument[]>;
  onOpenDoc: (entryId: string) => void;
  now: Date;
  selected: ReadonlySet<string>;
  onSelect: (ids: Set<string>) => void;
  busy: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  onApprove: (goals: Goal[]) => void;
  onReject: (goals: Goal[]) => void;
}

export function Digest(props: DigestProps) {
  const t = useT();
  const d = digest(props.goals, props.now);
  return (
    <section className="digest" aria-label={t("board.today")}>
      <p className="digest-summary">
        <strong>
          {t("digest.waiting", { count: d.cards.length + d.more })}
        </strong>{" "}
        <span className="muted">
          {t("digest.newProposals", { count: d.newToday })} ·{" "}
          {t("digest.running", { count: d.running })}
          {d.withFailures > 0 && (
            <> · {t("digest.failures", { count: d.withFailures })}</>
          )}
        </span>
      </p>
      {d.cards.length === 0 ? (
        <EmptyState
          title={t("digest.caughtUp")}
          description={t("digest.caughtUpHint")}
        />
      ) : (
        <>
          {props.canWrite && (
            <BulkBar
              pool={d.cards}
              selected={props.selected}
              onSelect={props.onSelect}
              busy={props.busy}
              onApprove={props.onApprove}
              onReject={props.onReject}
            />
          )}
          <ol className="digest-list">
            {d.cards.map((g) => (
              <DigestCard key={g.id} {...props} goal={g} />
            ))}
          </ol>
          {d.more > 0 && (
            <p className="muted small">{t("digest.more", { count: d.more })}</p>
          )}
        </>
      )}
    </section>
  );
}

function DigestCard(props: Omit<DigestProps, "goals"> & { goal: Goal }) {
  const { goal } = props;
  const t = useT();
  const ago = useAgo();
  const picked = props.selected.has(goal.id);
  const pick = (on: boolean) => {
    const next = new Set(props.selected);
    if (on) next.add(goal.id);
    else next.delete(goal.id);
    props.onSelect(next);
  };
  return (
    <li
      className={
        "dc" +
        (picked ? " picked" : "") +
        (props.openId === goal.id ? " open" : "")
      }
    >
      {props.canWrite && (
        <input
          type="checkbox"
          className="dc-check"
          aria-label={t("goal.select", { title: goal.title })}
          checked={picked}
          onChange={(e) => pick(e.target.checked)}
        />
      )}
      <div className="dc-main">
        <button
          type="button"
          className="dc-title"
          onClick={() => props.onOpen(goal.id)}
          dir="auto"
        >
          {goal.title}
        </button>
        <span className="by">
          <Avatar goal={goal} />
          {proposer(goal, t)} · {ago(goal.created_at, props.now)}
          <Badge>{t("goal.tasks", { count: taskTotal(goal.counts) })}</Badge>
        </span>
        {isHeld(goal) ? (
          <span className="why">
            {t("goal.heldRead", { why: goal.quarantined_because ?? "" })}
          </span>
        ) : (
          goal.body && (
            <p className="dc-body" dir="auto">
              {goal.body}
            </p>
          )
        )}
        {(props.docs[goal.id] ?? []).map((d) => (
          <button
            key={d.entry_id}
            type="button"
            className="dc-doc"
            onClick={() => props.onOpenDoc(d.entry_id)}
          >
            {DOC_ICON}
            <span>
              <strong dir="auto">{d.title}</strong>
              {d.trust !== "quarantined" && (
                <span className="muted" dir="auto">
                  {" "}
                  {d.summary}
                </span>
              )}
            </span>
          </button>
        ))}
        <ProgressBar counts={goal.counts} />
      </div>
      <div className="dc-acts">
        {props.canWrite && canBulkApprove(goal) ? (
          <Button
            className="small-button"
            disabled={props.busy}
            onClick={() => props.onApprove([goal])}
          >
            {t("goal.approve")}
          </Button>
        ) : (
          <Button
            variant="secondary"
            className="small-button"
            onClick={() => props.onOpen(goal.id)}
          >
            {t("goal.read")}
          </Button>
        )}
        {props.canWrite && (
          <Button
            variant="danger"
            className="small-button"
            disabled={props.busy}
            onClick={() => props.onReject([goal])}
          >
            {t("goal.reject")}
          </Button>
        )}
      </div>
    </li>
  );
}
