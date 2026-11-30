// Approvals (D31): what agents asked the person to approve. An agent's request carries a link to
// /a/<id>; the person opens it here, signed in, sees exactly what will change, and decides item by item. The
// Approvals page lists every request still waiting, so many can be cleared in one visit, and
// "Approve all" (D72) sends every request at once as the person left its ticks.
import { Alert, Button, EmptyState, Skeleton } from "panel-frame-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { approvalsApi, type Approval } from "./api.ts";
import { ApprovalCard } from "./ApprovalCard.tsx";
import { bulkPlan, type BulkPlan, type Choices } from "./approvalDecision.ts";

const POLL_MS = 20_000;

/** The page an approval link opens: one request. */
export function ApprovalLink({ id }: { id: string }) {
  const [approval, setApproval] = useState<Approval | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    approvalsApi.get(id).then(setApproval, (e: Error) => setError(e.message));
  }, [id]);
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!approval) return <Skeleton className="loading" />;
  return (
    <>
      <ApprovalCard approval={approval} onDecided={setApproval} />
      {approval.status !== "pending" && (
        <p className="muted">
          You can go back to the chat; the agent will see the answer.
        </p>
      )}
    </>
  );
}

function bulkLabel(plan: BulkPlan): string {
  const n = (k: number) => `${k} ${k === 1 ? "item" : "items"}`;
  if (plan.approve === 0 && plan.reject === 0) return "Pick something";
  if (plan.reject === 0) return `Approve all ${n(plan.approve)}`;
  if (plan.approve === 0) return `Reject ${n(plan.reject)}`;
  return `Approve ${plan.approve}, reject ${plan.reject}`;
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
      setError(
        `${failed} of ${plan.send.length} could not be sent (expired or changed). The rest are done.`,
      );
    }
  };
  if (waiting.length < 2) return null;
  return (
    <div className="approve-all-bar" role="region" aria-label="Approve all">
      <div className="approve-all-text">
        <strong>{waiting.length} requests waiting</strong>
        <span className="muted small">
          Untick what you don&apos;t want; it stays as it is.
        </span>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <Button
        disabled={props.busy || plan.send.length === 0}
        onClick={() => void send()}
      >
        {props.busy ? "Sending…" : bulkLabel(plan)}
      </Button>
    </div>
  );
}

/** Every request still waiting, refreshed while the page is open. */
export function Approvals() {
  const [list, setList] = useState<Approval[] | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);
  const onChoices = useCallback(
    (id: string, c: Choices) => setChoices((p) => ({ ...p, [id]: c })),
    [],
  );
  const onDecided = useCallback(
    (done: Approval) =>
      setList((l) => l && l.map((x) => (x.id === done.id ? done : x))),
    [],
  );

  if (!list) {
    return error ? (
      <Alert tone="error">{error}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  if (list.length === 0) {
    return (
      <EmptyState
        title="Nothing waiting"
        description="When an agent asks you to approve something, it shows up here."
      />
    );
  }
  const many = list.filter((a) => a.status === "pending").length > 1;
  return (
    <div className={many ? "approvals-with-bar" : undefined}>
      {error && <Alert tone="error">{error}</Alert>}
      <ApproveAllBar
        list={list}
        choices={choices}
        onDecided={onDecided}
        busy={busy}
        setBusy={setBusy}
      />
      {list.map((a) => (
        <ApprovalCard
          key={a.id}
          approval={a}
          onDecided={onDecided}
          onChoices={onChoices}
          busy={busy}
        />
      ))}
    </div>
  );
}
