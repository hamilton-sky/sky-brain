// Approvals (D31): what agents asked the person to approve. An agent's request carries a link to
// /a/<id>; the person opens it here, signed in, sees exactly what will change, and decides item by item. The
// Approvals page lists every request still waiting, so many can be cleared in one visit, and
// "Approve all" (D72) sends every request at once as the person left its ticks.
import { Alert, Button, EmptyState, Skeleton } from "panel-frame-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { approvalsApi, type Approval } from "./api.ts";
import { ApprovalCard } from "./ApprovalCard.tsx";
import { reviewGroups } from "./approvalReview.ts";
import {
  bulkPlan,
  initialChoices,
  type BulkPlan,
  type Choices,
} from "./approvalDecision.ts";
import { useT, type T } from "./i18n/index.ts";
import { useErrorText } from "./i18n/errors.ts";

const POLL_MS = 20_000;

/** The page an approval link opens: one request. */
export function ApprovalLink({
  id,
  onOpened,
  canWrite,
}: {
  id: string;
  onOpened: () => void;
  canWrite: boolean;
}) {
  const [approval, setApproval] = useState<Approval | null>(null);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const errorText = useErrorText();
  useEffect(() => {
    let live = true;
    approvalsApi.get(id).then(
      (approval) => {
        if (!live) return;
        setApproval(approval);
        onOpened();
      },
      (e: unknown) => setError(e),
    );
    return () => {
      live = false;
    };
  }, [id, onOpened]);
  if (error != null) return <Alert tone="error">{errorText(error)}</Alert>;
  if (!approval) return <Skeleton className="loading" />;
  return (
    <>
      <ApprovalCard
        approval={approval}
        onDecided={setApproval}
        canWrite={canWrite}
      />
      {approval.status !== "pending" && (
        <p className="muted">{t("approval.backToChat")}</p>
      )}
    </>
  );
}

function bulkLabel(plan: BulkPlan, t: T): string {
  if (plan.approve === 0 && plan.reject === 0) return t("approval.pick");
  if (plan.reject === 0)
    return t("approval.approveAll", { count: plan.approve });
  if (plan.approve === 0)
    return t("approval.rejectItems", { count: plan.reject });
  return t("approval.approveReject", {
    approve: plan.approve,
    reject: plan.reject,
  });
}

/**
 * One tap for every waiting request (D72). Each card keeps its own ticks; this sends them all.
 * Unticked items are left as they are, and a request with nothing picked stays waiting.
 */
function ApproveAllBar(props: {
  list: Approval[];
  choices: Record<string, Choices>;
  onDecided: (a: Approval) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const waiting = props.list.filter((a) => a.status === "pending");
  const plan = bulkPlan(waiting, props.choices);
  const send = async () => {
    props.setBusy(true);
    setError(null);
    let failed = 0;
    // One request at a time: each is its own decision on the server.
    for (const { id, items } of plan.send) {
      try {
        props.onDecided(await approvalsApi.decide(id, "approve", items));
      } catch {
        failed++;
        await approvalsApi.get(id).then(props.onDecided, () => {});
      }
    }
    props.setBusy(false);
    if (failed > 0) {
      setError(t("approval.sendFailed", { failed, total: plan.send.length }));
    }
  };
  if (waiting.length < 2) return null;
  return (
    <div
      className="approve-all-bar"
      role="region"
      aria-label={t("approval.allLabel")}
    >
      <div className="approve-all-text">
        <strong>{t("approval.waiting", { count: waiting.length })}</strong>
        <span className="muted small">{t("approval.untick")}</span>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        disabled={props.busy || plan.send.length === 0}
        onClick={() => void send()}
      >
        {props.busy ? t("approval.sending") : bulkLabel(plan, t)}
      </Button>
    </div>
  );
}

/** Every request still waiting, refreshed while the page is open. */
export function Approvals({ canWrite }: { canWrite: boolean }) {
  const [list, setList] = useState<Approval[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const errorText = useErrorText();
  const [choices, setChoices] = useState<Record<string, Choices>>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const load = useCallback(() => {
    // A refresh mid-send would show requests as still waiting.
    if (busyRef.current) return;
    approvalsApi.pending().then(
      (a) => {
        // Keep the requests decided on this page, so their answer stays on screen.
        setList((old) => [
          ...a,
          ...(old ?? []).filter(
            (x) => x.status !== "pending" && !a.some((y) => y.id === x.id),
          ),
        ]);
        setError(null);
      },
      (e: unknown) => setError(e),
    );
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);
  const updateChoices = (
    approval: Approval,
    update: (choices: Choices) => Choices,
  ) =>
    setChoices((previous) => ({
      ...previous,
      [approval.id]: update(previous[approval.id] ?? initialChoices(approval)),
    }));
  const onDecided = useCallback(
    (done: Approval) =>
      setList((l) => l && l.map((x) => (x.id === done.id ? done : x))),
    [],
  );

  if (!list) {
    return error != null ? (
      <Alert tone="error">{errorText(error)}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  if (list.length === 0) {
    return (
      <EmptyState
        title={t("approval.none")}
        description={t("approval.noneHint")}
      />
    );
  }
  const many =
    canWrite && list.filter((a) => a.status === "pending").length > 1;
  const groups = reviewGroups(list);
  const split = new Set(
    groups.flatMap((group) =>
      group.items.length > 1 || group.conflict
        ? group.items.map(({ approval }) => approval.id)
        : [],
    ),
  );
  const rendered = new Set<string>();
  const renderCard = (approval: Approval, items?: Approval["items"]) => (
    <ApprovalCard
      key={approval.id}
      approval={approval}
      canWrite={canWrite}
      shownItems={items}
      onDecided={onDecided}
      reviewChoices={choices[approval.id] ?? initialChoices(approval)}
      onChoices={(_, update) => updateChoices(approval, update)}
      busy={busy}
      onBusy={setBusy}
    />
  );
  return (
    <div className={many ? "approvals-with-bar" : undefined}>
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {canWrite && (
        <ApproveAllBar
          list={list}
          choices={choices}
          onDecided={onDecided}
          busy={busy}
          setBusy={setBusy}
        />
      )}
      {groups.map((group) => {
        const { approval, item } = group.items[0]!;
        if (group.items.length === 1) {
          if (split.has(approval.id) && approval.items.length > 1) {
            return <div key={group.key}>{renderCard(approval, [item])}</div>;
          }
          if (rendered.has(approval.id)) return null;
          rendered.add(approval.id);
          return renderCard(approval);
        }
        return (
          <details className="approval-group" key={group.key}>
            <summary>
              <strong dir="auto">{item.title}</strong>{" "}
              <span>
                {t("approval.repeated", { count: group.items.length })}
              </span>
              {group.conflict && <strong>{t("approval.conflict")}</strong>}
            </summary>
            {group.items.map(({ approval, item }) =>
              renderCard(approval, [item]),
            )}
          </details>
        );
      })}
    </div>
  );
}
