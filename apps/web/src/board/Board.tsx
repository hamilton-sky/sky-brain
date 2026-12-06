// One project's board, built for fast review: "Today" is a digest of up to ten goals waiting
// for you, and "All goals" is the card board (Needs you, To do, In progress, Done).
// Opening a goal shows it as a dialog over the board; its documents open on their own page
// (/docs/<id>) to read, edit and comment on.
// Approve and reject work on one goal or many; only a person can do either, so they live here.
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import { api, type Goal, type GoalDocument, type Project } from "../api.ts";
import { useT } from "../i18n/index.ts";
import { useErrorText } from "../i18n/errors.ts";
import { navigate } from "../router.ts";
import { ViewSwitch } from "../ViewSwitch.tsx";
import { type BulkAction, describeBulk, runBulk } from "./bulk.ts";
import { BulkBar } from "./BulkBar.tsx";
import { canReject, type Column, columnOf, COLUMNS } from "./columns.ts";
import { Digest } from "./Digest.tsx";
import { GoalPanel } from "./GoalPanel.tsx";
import { GoalTile } from "./GoalTile.tsx";
import { NewGoal } from "./NewGoal.tsx";
import "./board.css";
import "./docs.css";
import "./review.css";

const REFRESH_MS = 15_000;
const VIEW_KEY = "sky-brain.board-view";
type View = "today" | "board";

function rememberedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "board" ? "board" : "today";
  } catch {
    return "today";
  }
}

const openDoc = (entryId: string) => navigate({ page: "doc", entryId });

export function Board({
  project,
  openGoal,
  canWrite,
}: {
  project: Project;
  /** A goal to open on arrival (/goals/<id>, from the brain view). */
  openGoal?: string;
  canWrite: boolean;
}) {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [docs, setDocs] = useState<Record<string, GoalDocument[]>>({});
  // Identity names by id (D75), for the chip on each goal; none when the call fails.
  const [identities, setIdentities] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    api.hats().then(
      (hs) => setIdentities(new Map(hs.map((h) => [h.id, h.name]))),
      () => undefined,
    );
  }, []);
  const t = useT();
  const errorText = useErrorText();
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<View>(rememberedView);
  const [tab, setTab] = useState<Column>("needs");
  const [openId, setOpenId] = useState<string | null>(openGoal ?? null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState<Goal[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(() => {
    api.goals(project.id).then(
      (r) => {
        setGoals(r.goals);
        setDocs(r.documents ?? {});
        setNow(new Date());
        setError(null);
      },
      (e: unknown) => setError(e),
    );
  }, [project.id]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Arriving again from the brain view while this board is up opens the new goal too.
  useEffect(() => {
    if (openGoal) setOpenId(openGoal);
  }, [openGoal]);
  const closeGoal = () => {
    setOpenId(null);
    if (openGoal) navigate({ page: "board" }, true);
  };

  const pickView = (v: View) => {
    setView(v);
    setSelected(new Set());
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Private windows may refuse storage; the view still switches.
    }
  };

  const bulk = (action: BulkAction, list: Goal[]) => {
    if (list.length === 0) return;
    setBusy(true);
    setNotice(null);
    void runBulk(list, (id) => api.goalAction(id, action)).then((r) => {
      setBusy(false);
      setNotice({
        ok: r.failed.length === 0,
        text: describeBulk(action, r, t, errorText),
      });
      setSelected(new Set());
      load();
    });
  };

  const open = goals?.find((g) => g.id === openId) ?? null;
  const colOf = (g: Goal) => columnOf(g, showArchived);
  const visible = (goals ?? []).filter((g) => colOf(g) !== null);
  const needs = visible.filter((g) => colOf(g) === "needs");
  const archived = (goals ?? []).filter(
    (g) => g.archived_at && g.status !== "cancelled",
  ).length;
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  };

  return (
    <section className="board">
      <div className="section-head">
        <ViewSwitch
          label={t("board.view")}
          value={view}
          onChange={pickView}
          views={[
            [
              "today",
              needs.length
                ? t("board.todayCount", { count: Math.min(needs.length, 10) })
                : t("board.today"),
            ],
            ["board", t("board.allGoals")],
          ]}
        />
        {canWrite && !adding && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            {t("board.newGoal")}
          </Button>
        )}
      </div>
      {adding && (
        <NewGoal
          projectId={project.id}
          onDone={(created) => {
            setAdding(false);
            if (created) load();
          }}
        />
      )}
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {notice && (
        <Alert tone={notice.ok ? "success" : "warning"}>{notice.text}</Alert>
      )}
      {goals === null ? (
        <Skeleton className="loading" />
      ) : (
        <div className="layout">
          <div className="layout-main">
            {view === "today" ? (
              <Digest
                goals={goals}
                docs={docs}
                canWrite={canWrite}
                onOpenDoc={openDoc}
                now={now}
                selected={selected}
                onSelect={setSelected}
                busy={busy}
                openId={openId}
                onOpen={setOpenId}
                onApprove={(l) => bulk("approve", l)}
                onReject={setRejecting}
              />
            ) : visible.length === 0 ? (
              <EmptyState
                title={t("board.noGoals")}
                description={t("board.noGoalsHint")}
              />
            ) : (
              <>
                {canWrite && (
                  <BulkBar
                    pool={needs}
                    selected={selected}
                    onSelect={setSelected}
                    busy={busy}
                    onApprove={(l) => bulk("approve", l)}
                    onReject={setRejecting}
                  />
                )}
                <div
                  className="tabs"
                  role="tablist"
                  aria-label={t("board.columns")}
                >
                  {COLUMNS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="tab"
                      className="tab"
                      aria-selected={tab === c}
                      onClick={() => setTab(c)}
                    >
                      {t(`column.${c}`)}
                      <span className="c">
                        {visible.filter((g) => colOf(g) === c).length}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="cols">
                  {COLUMNS.map((c) => {
                    const list = visible.filter((g) => colOf(g) === c);
                    return (
                      <section
                        key={c}
                        className={`col ${c}${tab === c ? " show" : ""}`}
                        aria-label={t(`column.${c}`)}
                      >
                        <div className="col-h">
                          <span className="dot" />
                          <span>{t(`column.${c}`)}</span>
                          <span className="count">{list.length}</span>
                        </div>
                        {list.map((g) => (
                          <GoalTile
                            key={g.id}
                            goal={g}
                            now={now}
                            open={openId === g.id}
                            docs={docs[g.id] ?? []}
                            identity={
                              g.identity_id
                                ? identities.get(g.identity_id)
                                : undefined
                            }
                            onOpen={() =>
                              setOpenId(openId === g.id ? null : g.id)
                            }
                            {...(canWrite && canReject(g)
                              ? {
                                  picked: selected.has(g.id),
                                  onPick: (on: boolean) => toggle(g.id, on),
                                }
                              : {})}
                          />
                        ))}
                        {list.length === 0 && (
                          <div className="empty">{t("board.nothingHere")}</div>
                        )}
                        {c === "done" && archived > 0 && (
                          <button
                            type="button"
                            className="show-archived"
                            onClick={() => setShowArchived(!showArchived)}
                          >
                            {showArchived
                              ? t("board.hideArchived")
                              : t("board.showArchived", { count: archived })}
                          </button>
                        )}
                      </section>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          {open && (
            <GoalPanel
              goal={open}
              canWrite={canWrite}
              now={now}
              onClose={closeGoal}
              onChanged={load}
              onReject={setRejecting}
              onOpenDoc={openDoc}
            />
          )}
        </div>
      )}
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={
          rejecting?.length === 1
            ? t("board.rejectOne", { title: rejecting[0]!.title })
            : t("board.rejectMany", { count: rejecting?.length ?? 0 })
        }
        description={t("board.rejectBody")}
        confirmLabel={t("goal.reject")}
        cancelLabel={t("board.keep")}
        onConfirm={() => {
          const list = rejecting ?? [];
          setRejecting(null);
          if (list.some((g) => g.id === openId)) setOpenId(null);
          bulk("cancel", list);
        }}
      />
    </section>
  );
}
