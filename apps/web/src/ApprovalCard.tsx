// One approval request (D31, D39). The person decides item by item: tick what to approve, mark
// what to reject, leave the rest as it is. An entry they approve can be kept where the agent
// suggested or in another memory: Self-memory, a notebook in Long-term memory, or left in the Inbox.
import { Alert, Badge, Button, Card, Select } from "panel-frame-ui";
import { useState } from "react";
import {
  ApiError,
  approvalsApi,
  type Approval,
  type ApprovalItem,
  type ApprovalTarget,
  type ItemDecision,
} from "./api.ts";
import {
  actionOf,
  countOf,
  decisionItems,
  initialChoices,
  type Action,
  type Choices,
} from "./approvalDecision.ts";
import { ReviewEvidence } from "./ApprovalReviewEvidence.tsx";
import { MemoryTypeChip } from "./MemoryTypeChip.tsx";
import type { MemoryType } from "./memoryType.ts";
import { useT, type T } from "./i18n/index.ts";
import { useErrorText } from "./i18n/errors.ts";

/** An archive item (D73) reads "Archived"; a no on it leaves the goal on the Board. */
function outcomeText(item: ApprovalItem, already: boolean, t: T): string {
  const o = item.outcome!;
  const word =
    item.archive && o === "approved"
      ? "archived"
      : item.archive && o === "rejected"
        ? "keptOnBoard"
        : o;
  return t(already ? `approval.already.${word}` : `approval.outcome.${word}`);
}

/** The agent's id without the transport: `mcp/claude.ai/po` reads as `claude.ai/po`. */
const agentLabel = (id: string) => id.replace(/^mcp\//, "");

function minutesLeft(approval: Approval): number {
  return Math.max(
    0,
    Math.round((Date.parse(approval.expires_at) - Date.now()) / 60_000),
  );
}

function targetOptions(targets: ApprovalTarget[], t: T) {
  return targets.map((target) => ({
    value: target.id,
    label: target.layer === "core" ? t("part.core") : target.name,
    description: t(`approval.target.${target.layer}`),
  }));
}

function ItemRow(props: {
  item: ApprovalItem;
  pending: boolean;
  canDecide: boolean;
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
  const t = useT();
  const where = props.targets.find((t) => t.id === item.memory_id);
  return (
    <li className={`approval-item is-${props.canDecide ? action : "done"}`}>
      {props.canDecide ? (
        <input
          type="checkbox"
          className="approval-check"
          aria-label={t("approval.approveItem", { title: item.title })}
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
            {t(
              item.archive
                ? "approval.kind.archive"
                : item.kind === "goal"
                  ? "approval.kind.goal"
                  : item.kind === "keeper_change"
                    ? "approval.kind.keeper"
                    : "approval.kind.memory",
            )}
          </Badge>
          <span className="t" dir="auto">
            {item.title}
          </span>
          {item.kind === "entry" &&
            (props.canDecide && action === "approve" ? (
              <MemoryTypeChip
                type={props.type}
                onChange={(type) => Promise.resolve(props.onType(type))}
              />
            ) : (
              item.memory_type && <MemoryTypeChip type={item.memory_type} />
            ))}
          {where && (
            <span className="muted">
              {t("approval.inPart", { part: t(`part.${where.layer}`) })}
            </span>
          )}
          {item.changed && !item.outcome && (
            <Badge tone="warning">{t("approval.changed")}</Badge>
          )}
          {item.outcome && (
            <Badge tone={item.outcome === "approved" ? "accent" : "neutral"}>
              {outcomeText(item, props.pending || props.elsewhere, t)}
            </Badge>
          )}
        </div>
        <ReviewEvidence item={item} />
        {props.canDecide &&
          !item.changed &&
          action === "approve" &&
          item.kind === "entry" &&
          !item.retype &&
          props.targets.length > 0 && (
            <Select
              className="approval-target"
              variant="compact"
              label={t("approval.saveTo")}
              value={props.target}
              onValueChange={props.onTarget}
              options={targetOptions(
                // Filing (D70) asks for another part: where it is now is no answer.
                item.file
                  ? props.targets.filter((t) => t.id !== item.memory_id)
                  : props.targets,
                t,
              )}
            />
          )}
        {props.pending && item.retype && action !== "reject" && (
          <p className="muted small">{t("approval.retype")}</p>
        )}
        {props.pending && item.file && action !== "reject" && (
          <p className="muted small">{t("approval.file")}</p>
        )}
        {props.canDecide && action === "reject" && (
          <p className="muted small">
            {t(
              item.archive
                ? "approval.rejectArchive"
                : item.kind === "goal"
                  ? "approval.rejectGoal"
                  : item.kind === "keeper_change"
                    ? "approval.rejectKeeper"
                    : item.retype || item.file
                      ? "approval.rejectKept"
                      : "approval.rejectNote",
            )}
          </p>
        )}
      </div>
      {props.canDecide && !item.changed && (
        <Button
          variant="quiet"
          className="approval-reject-one"
          aria-pressed={action === "reject"}
          onClick={() =>
            props.onAction(action === "reject" ? "skip" : "reject")
          }
        >
          {t(action === "reject" ? "approval.undoReject" : "goal.reject")}
        </Button>
      )}
    </li>
  );
}

function summaryLabel(approve: number, reject: number, t: T): string {
  if (approve === 0 && reject === 0) return t("approval.pick");
  if (reject === 0) return t("approval.approveN", { count: approve });
  if (approve === 0) return t("approval.rejectN", { count: reject });
  return t("approval.approveReject", { approve, reject });
}

export function ApprovalCard(props: {
  approval: Approval;
  canWrite?: boolean;
  onDecided: (a: Approval) => void;
  shownItems?: ApprovalItem[];
  reviewChoices?: Choices;
  onChoices?: (id: string, update: (choices: Choices) => Choices) => void;
  onBusy?: (busy: boolean) => void;
  /** The page is sending every request at once. */
  busy?: boolean;
}) {
  const { approval } = props;
  const pending = approval.status === "pending";
  const canDecide = pending && props.canWrite !== false;
  // Every item was decided elsewhere (the board's own Approve, say) before this link was used.
  const elsewhere =
    !pending &&
    approval.decided_at === null &&
    (approval.status === "approved" || approval.status === "rejected");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const errorText = useErrorText();
  const [localChoices, setLocalChoices] = useState(() =>
    initialChoices(approval),
  );
  const choices = props.reviewChoices ?? localChoices;
  const setChoices = (update: (choices: Choices) => Choices) => {
    if (props.onChoices) props.onChoices(approval.id, update);
    else setLocalChoices(update);
  };
  const { targets, types } = choices;
  const shown = props.shownItems ?? approval.items;
  const partial = shown.length < approval.items.length;
  const approveN = countOf(approval, choices, "approve");
  const rejectN = countOf(approval, choices, "reject");

  const send = (action: "approve" | "reject") => {
    setBusy(true);
    props.onBusy?.(true);
    setError(null);
    const items: ItemDecision[] | undefined =
      action === "approve" ? decisionItems(approval, choices) : undefined;
    approvalsApi.decide(approval.id, action, items).then(
      (a) => {
        setBusy(false);
        props.onBusy?.(false);
        props.onDecided(a);
      },
      (e: unknown) => {
        setBusy(false);
        props.onBusy?.(false);
        setError(e);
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
        <h2 dir="auto">
          {props.shownItems ? (
            <a href={approval.path}>{approval.reason}</a>
          ) : (
            approval.reason
          )}
        </h2>
        <Badge tone={pending ? "accent" : "neutral"}>
          {t(`approval.status.${approval.status}`)}
        </Badge>
      </div>
      <p className="muted">
        {t("approval.askedBy", { who: agentLabel(approval.requested_by) })}
        {pending &&
          ` · ${t("approval.expiresIn", { count: minutesLeft(approval) })}`}
      </p>
      {pending && approval.items.some((i) => i.archive) && (
        <p className="muted small">{t("approval.archiveNote")}</p>
      )}
      {elsewhere && <p className="muted">{t("approval.elsewhere")}</p>}
      {canDecide &&
        all > 1 &&
        !partial &&
        approval.items.some((i) => !i.changed) && (
          <label className="approval-all">
            <input
              type="checkbox"
              checked={
                approveN === approval.items.filter((i) => !i.changed).length
              }
              onChange={(e) => setAll(e.target.checked)}
            />
            {t("approval.selectAll")}
          </label>
        )}
      <ul className="approval-items">
        {shown.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            pending={pending}
            canDecide={canDecide}
            elsewhere={elsewhere}
            action={actionOf(item, choices)}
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
            onType={(type) =>
              setChoices((c) => ({
                ...c,
                types: { ...c.types, [item.id]: type },
              }))
            }
          />
        ))}
      </ul>
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {canDecide && partial && (
        <p className="muted small">
          {t("approval.wholeRequest", { count: all })}
        </p>
      )}
      {canDecide && (
        <div className="approval-actions">
          <Button
            disabled={busy || props.busy || approveN + rejectN === 0}
            onClick={() => send("approve")}
          >
            {summaryLabel(approveN, rejectN, t)}
          </Button>
          <Button
            variant="secondary"
            disabled={busy || props.busy}
            onClick={() => send("reject")}
          >
            {t(all > 1 ? "approval.rejectAll" : "goal.reject")}
          </Button>
          {approveN + rejectN < all && (
            <span className="muted small">
              {t("approval.leftAs", { count: all - approveN - rejectN })}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
