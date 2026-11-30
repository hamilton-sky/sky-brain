// One approval request (D31, D39). The person decides item by item: tick what to approve, mark
// what to reject, leave the rest as it is. An entry they approve can be kept where the agent
// suggested or in another memory: Self-memory, a notebook in Long-term memory, or left in the Inbox.
import { Alert, Badge, Button, Card, Select } from "panel-frame-ui";
import { useEffect, useState } from "react";
import {
  ApiError,
  approvalsApi,
  type Approval,
  type ApprovalItem,
  type ApprovalTarget,
  type ItemDecision,
} from "./api.ts";
import {
  countOf,
  decisionItems,
  initialChoices,
  type Action,
  type Choices,
} from "./approvalDecision.ts";
import { MemoryTypeChip } from "./MemoryTypeChip.tsx";
import type { MemoryType } from "./memoryType.ts";

const STATUS_TEXT: Record<Approval["status"], string> = {
  pending: "Waiting for you",
  approved: "Done",
  rejected: "Rejected",
  expired: "Expired: ask the agent again",
  superseded: "Something changed since it was asked: nothing was applied",
};

const OUTCOME: Record<NonNullable<ApprovalItem["outcome"]>, string> = {
  approved: "Approved",
  rejected: "Rejected",
  skipped: "Left as it was",
};

/** An archive item (D73) reads "Archived"; a no on it leaves the goal on the Board. */
function outcomeText(item: ApprovalItem, already: boolean): string {
  const o = item.outcome!;
  const word =
    item.archive && o === "approved"
      ? "Archived"
      : item.archive && o === "rejected"
        ? "Kept on the Board"
        : OUTCOME[o];
  return already ? `Already ${word.toLowerCase()}` : word;
}

const LAYER_WORD: Record<ApprovalTarget["layer"], string> = {
  core: "Self-memory",
  long: "Long-term memory",
  short: "Inbox",
};

/** The agent's id without the transport: `mcp/claude.ai/po` reads as `claude.ai/po`. */
const agentLabel = (id: string) => id.replace(/^mcp\//, "");

function minutesLeft(approval: Approval): number {
  return Math.max(
    0,
    Math.round((Date.parse(approval.expires_at) - Date.now()) / 60_000),
  );
}

function targetOptions(targets: ApprovalTarget[]) {
  return targets.map((t) => ({
    value: t.id,
    label: t.layer === "core" ? "Self-memory" : t.name,
    description:
      t.layer === "core"
        ? "Who you are; only you write here"
        : t.layer === "long"
          ? "Long-term memory: what lasts"
          : "Inbox: stays here and fades",
  }));
}

function ItemRow(props: {
  item: ApprovalItem;
  pending: boolean;
  /** The request was settled outside this page (no one decided it here). */
  elsewhere: boolean;
  action: Action;
  onAction: (a: Action) => void;
  target: string;
  onTarget: (id: string) => void;
  targets: ApprovalTarget[];
  /** The person's pick of memory type (D57), starting from the agent's suggestion. */
  type: MemoryType | null;
  onType: (t: MemoryType | null) => void;
}) {
  const { item, action } = props;
  const where = props.targets.find((t) => t.id === item.memory_id);
  return (
    <li className={`approval-item is-${props.pending ? action : "done"}`}>
      {props.pending ? (
        <input
          type="checkbox"
          className="approval-check"
          aria-label={`Approve "${item.title}"`}
          checked={action === "approve"}
          disabled={item.changed}
          onChange={(e) =>
            props.onAction(e.target.checked ? "approve" : "skip")
          }
        />
      ) : null}
      <div className="approval-item-main">
        <div className="approval-item-title">
          <Badge tone="neutral">
            {item.archive
              ? "Archive"
              : item.kind === "goal"
                ? "Goal"
                : "Memory"}
          </Badge>
          <span className="t">{item.title}</span>
          {item.kind === "entry" &&
            (props.pending && action === "approve" ? (
              <MemoryTypeChip
                type={props.type}
                onChange={(t) => Promise.resolve(props.onType(t))}
              />
            ) : (
              item.memory_type && <MemoryTypeChip type={item.memory_type} />
            ))}
          {where && <span className="muted">in {LAYER_WORD[where.layer]}</span>}
          {item.changed && !item.outcome && (
            <Badge tone="warning">changed since it was asked</Badge>
          )}
          {item.outcome && (
            <Badge tone={item.outcome === "approved" ? "accent" : "neutral"}>
              {outcomeText(item, props.pending || props.elsewhere)}
            </Badge>
          )}
        </div>
        {props.pending &&
          action === "approve" &&
          item.kind === "entry" &&
          !item.retype &&
          props.targets.length > 0 && (
            <Select
              className="approval-target"
              variant="compact"
              label="Save to"
              value={props.target}
              onValueChange={props.onTarget}
              options={targetOptions(
                // Filing (D70) asks for another part: where it is now is no answer.
                item.file
                  ? props.targets.filter((t) => t.id !== item.memory_id)
                  : props.targets,
              )}
            />
          )}
        {props.pending && item.retype && action !== "reject" && (
          <p className="muted small">
            Already kept: this only asks to change its memory type.
          </p>
        )}
        {props.pending && item.file && action !== "reject" && (
          <p className="muted small">
            Already kept: this asks to keep it in the part you pick, too.
          </p>
        )}
        {props.pending && action === "reject" && (
          <p className="muted small">
            {item.archive
              ? "It stays on the Board as it is."
              : item.kind === "goal"
                ? "The goal will be cancelled."
                : item.retype || item.file
                  ? "It stays where it is, still kept."
                  : "The note will be rejected; agents stop seeing it."}
          </p>
        )}
      </div>
      {props.pending && !item.changed && (
        <Button
          variant="quiet"
          className="approval-reject-one"
          aria-pressed={action === "reject"}
          onClick={() =>
            props.onAction(action === "reject" ? "skip" : "reject")
          }
        >
          {action === "reject" ? "Undo reject" : "Reject"}
        </Button>
      )}
    </li>
  );
}

function summaryLabel(approve: number, reject: number): string {
  if (approve === 0 && reject === 0) return "Pick something";
  const parts = [];
  if (approve > 0) parts.push(`Approve ${approve}`);
  if (reject > 0) parts.push(`${approve > 0 ? "reject" : "Reject"} ${reject}`);
  return parts.join(", ");
}

export function ApprovalCard(props: {
  approval: Approval;
  onDecided: (a: Approval) => void;
  /** Told the person's current picks, for the page's "Approve all". */
  onChoices?: (id: string, c: Choices) => void;
  /** The page is sending every request at once. */
  busy?: boolean;
}) {
  const { approval } = props;
  const pending = approval.status === "pending";
  // Every item was decided elsewhere (the board's own Approve, say) before this link was used.
  const elsewhere =
    !pending &&
    approval.decided_at === null &&
    (approval.status === "approved" || approval.status === "rejected");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choices>(() =>
    initialChoices(approval),
  );
  const { onChoices } = props;
  // The Approvals page reads every card's picks for "Approve all" (D72).
  useEffect(() => {
    onChoices?.(approval.id, choices);
  }, [onChoices, approval.id, choices]);
  const { actions, targets, types } = choices;
  const approveN = countOf(approval, choices, "approve");
  const rejectN = countOf(approval, choices, "reject");

  const send = (action: "approve" | "reject") => {
    setBusy(true);
    setError(null);
    const items: ItemDecision[] | undefined =
      action === "approve" ? decisionItems(approval, choices) : undefined;
    approvalsApi.decide(approval.id, action, items).then(
      (a) => {
        setBusy(false);
        props.onDecided(a);
      },
      (e: unknown) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : String(e));
        // The server closed it (expired, superseded): show the new state.
        if (e instanceof ApiError && (e.status === 409 || e.status === 410)) {
          approvalsApi.get(approval.id).then(props.onDecided, () => {});
        }
      },
    );
  };

  const all = approval.items.length;
  const setAll = (on: boolean) =>
    setChoices((c) => ({
      ...c,
      actions: Object.fromEntries(
        approval.items.map((i) => [
          i.id,
          i.changed
            ? "skip"
            : on
              ? "approve"
              : c.actions[i.id] === "reject"
                ? "reject"
                : "skip",
        ]),
      ),
    }));

  return (
    <Card className="approval">
      <div className="section-head">
        <h2>{approval.reason}</h2>
        <Badge tone={pending ? "accent" : "neutral"}>
          {STATUS_TEXT[approval.status]}
        </Badge>
      </div>
      <p className="muted">
        Asked by {agentLabel(approval.requested_by)}
        {pending && ` · expires in ${minutesLeft(approval)} min`}
      </p>
      {pending && approval.items.some((i) => i.archive) && (
        <p className="muted small">
          These goals are done and filed in Long-term memory. A yes takes each
          ticked goal off the Board; Unarchive brings it back.
        </p>
      )}
      {elsewhere && (
        <p className="muted">
          You already decided this on the board, so there is nothing left to
          approve here.
        </p>
      )}
      {pending && all > 1 && (
        <label className="approval-all">
          <input
            type="checkbox"
            checked={
              approveN === approval.items.filter((i) => !i.changed).length
            }
            onChange={(e) => setAll(e.target.checked)}
          />
          Select all
        </label>
      )}
      <ul className="approval-items">
        {approval.items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            pending={pending}
            elsewhere={elsewhere}
            action={actions[item.id] ?? "skip"}
            onAction={(a) =>
              setChoices((c) => ({
                ...c,
                actions: { ...c.actions, [item.id]: a },
              }))
            }
            target={targets[item.id] ?? ""}
            onTarget={(id) =>
              setChoices((c) => ({
                ...c,
                targets: { ...c.targets, [item.id]: id },
              }))
            }
            targets={approval.targets}
            type={types[item.id] ?? null}
            onType={(t) =>
              setChoices((c) => ({ ...c, types: { ...c.types, [item.id]: t } }))
            }
          />
        ))}
      </ul>
      {error && <Alert tone="error">{error}</Alert>}
      {pending && (
        <div className="approval-actions">
          <Button
            disabled={busy || props.busy || approveN + rejectN === 0}
            onClick={() => send("approve")}
          >
            {summaryLabel(approveN, rejectN)}
          </Button>
          <Button
            variant="secondary"
            disabled={busy || props.busy}
            onClick={() => send("reject")}
          >
            {all > 1 ? "Reject all" : "Reject"}
          </Button>
          {approveN + rejectN < all && (
            <span className="muted small">
              {all - approveN - rejectN} left as{" "}
              {all - approveN - rejectN === 1 ? "it is" : "they are"}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
