// The brain view (D40): the header's star brain opens big in the middle of the screen and splits
// into its layers: Self-memory in the middle, the Board in front, the Inbox below, the Long-term memory
// behind. Clicking a part shows its agents and what it holds; clicking an item goes there.
// The stars are brain.js's own (public, same as the sign-in page); this file feeds it data.
// Focus mode (D59) zooms into one part: FocusCanvas draws it, FocusPanel lists it.
import { Alert, Button } from "panel-frame-ui";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { navigate } from "../router.ts";
import { POLL, usePolling } from "../usePolling.ts";
import { BrainPanel } from "./BrainPanel.tsx";
import {
  activeColours,
  linkOf,
  loadBrain,
  PARTS,
  type BrainData,
  type Part,
  type PartItem,
  type PartLink,
} from "./brainData.ts";
import { makeOverlay } from "./brainOverlay.ts";
import { countText, partName } from "./brainText.ts";
import { useOverlay } from "./useOverlay.ts";
import { liveFlows } from "./liveFlows.ts";
import { HatLens } from "./BrainChips.tsx";
import { useSearch } from "./useSearch.ts";
import { FocusCanvas } from "./FocusCanvas.tsx";
import { sceneOf } from "./focusModel.ts";
import { FocusPanel, type FocusTab } from "./FocusPanel.tsx";
import { useFocus } from "./useFocus.ts";
import { useSheet } from "./useSheet.ts";
import { useT } from "../i18n/index.ts";
import { useErrorText } from "../i18n/errors.ts";
import "./brain.css";
import "./focus.css";
import "./sheet.css";

interface BrainCanvas extends HTMLCanvasElement {
  skyBrain?: {
    highlight: (p: Part | null) => void;
    split: (on: boolean) => void;
    agents: (m: Partial<Record<Part, string>>) => void;
  };
  skyBrainOverlay?: ReturnType<typeof makeOverlay>;
}

const SPLIT_AFTER_MS = 900;

export function BrainView({
  name,
  onClose,
}: {
  name: string;
  onClose: () => void;
}) {
  const canvas = useRef<BrainCanvas>(null);
  const [data, setData] = useState<BrainData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const errorText = useErrorText();
  const [picked, setPicked] = useState<Part | null>(null);
  const [query, setQuery] = useState("");
  const [tip, setTip] = useState<{ part: Part; x: number; y: number } | null>(
    null,
  );
  const [split, setSplit] = useState(false);
  const t = useT();
  const [focus, setFocus] = useState(false);
  const [lens, setLens] = useState<string | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  const [tab, setTab] = useState<FocusTab>("part");
  const focusData = useFocus(focus);
  const sheet = useSheet();
  const focused = focus && picked !== null;
  const scene = useMemo(
    () =>
      data && picked && focusData
        ? sceneOf(
            data,
            picked,
            focusData.agents,
            focusData.hats,
            { lens, picked: agent },
            t,
          )
        : null,
    [data, picked, focusData, lens, agent, t],
  );
  const pickAgent = (id: string) => {
    setAgent(id);
    setTab("agent");
    sheet.setUp(true);
  };
  const { overlay } = useOverlay();
  const results = useSearch(data, picked, query);
  const live = useMemo(() => (data ? liveFlows(data, t) : []), [data, t]);
  // The part under the pointer, as brain.js last reported it.
  const hovered = useRef<Part | null>(null);

  const pick = useCallback((p: Part | null) => {
    setPicked(p);
    setQuery("");
  }, []);
  const splitRef = useRef(false);
  // Splits the whole brain into its parts (optionally picking one), or puts it back together.
  const splitTo = useCallback(
    (on: boolean, p: Part | null = null) => {
      canvas.current?.skyBrain?.split(on);
      splitRef.current = on;
      setSplit(on);
      pick(p);
    },
    [pick],
  );

  // Draw the brain, hang the overlay on it, and split it once it has formed. (The whole brain,
  // with what each part is, is the About page, D62.)
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.skyBrainOverlay = makeOverlay(() => overlay.current);
    window.skyBrainInit?.(c);
    const onPick = (e: Event) => {
      const p = (e as CustomEvent<Part>).detail;
      if (splitRef.current) pick(p);
      else splitTo(true, p);
    };
    const onHover = (e: Event) => {
      hovered.current = (e as CustomEvent<Part | null>).detail;
      if (!hovered.current) setTip(null);
    };
    c.addEventListener("brain:pick", onPick);
    c.addEventListener("brain:hover", onHover);
    const t = setTimeout(() => splitTo(true), SPLIT_AFTER_MS);
    return () => {
      clearTimeout(t);
      c.removeEventListener("brain:pick", onPick);
      c.removeEventListener("brain:hover", onHover);
    };
  }, [pick, splitTo]);

  // Read again every minute while the page is visible, so agents that start or stop working
  // show up while it is open (D86).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const read = useCallback(() => {
    loadBrain().then(
      (d) => mounted.current && (setData(d), setError(null)),
      (e: unknown) => mounted.current && setError(e),
    );
  }, []);
  usePolling(read, POLL.brain);

  useEffect(() => {
    if (!data) return;
    for (const p of PARTS)
      overlay.current.labels[p].count = countText(data[p], t);
    overlay.current.live = live;
    canvas.current?.skyBrain?.agents(activeColours(data));
  }, [data, live, t]);

  useEffect(() => {
    canvas.current?.skyBrain?.highlight(picked);
  }, [picked, split]);

  const showLink = useCallback((l: PartLink | null) => {
    overlay.current.link = l ? [l.from, l.to] : null;
  }, []);
  const linkFor = useMemo(
    () => (item: PartItem) =>
      data && picked ? linkOf(data, picked, item) : null,
    [data, picked],
  );

  const go = (route: Parameters<typeof navigate>[0]) => {
    onClose();
    navigate(route);
  };
  const step = (by: number) => {
    const i = picked ? PARTS.indexOf(picked) : -1;
    pick(PARTS[(i + by + PARTS.length) % PARTS.length]!);
  };
  const swipeFrom = useRef<number | null>(null);

  // On <body>, so the view sits above the shell and its tooltips, not inside its main area.
  return createPortal(
    <div
      className={`${focused ? "bv bv-focused" : split ? "bv bv-split" : "bv"}${sheet.up ? " bv-sheet-up" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (focused) setFocus(false);
          else onClose();
          return;
        }
        if ((e.target as HTMLElement).tagName === "INPUT") return;
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[
          e.key
        ];
        if (by) {
          step(by);
          e.preventDefault();
        }
        if (e.key === "Enter" && picked && e.target === canvas.current) {
          go(
            picked === "work"
              ? { page: "board" }
              : { page: "layer", layer: picked },
          );
        }
      }}
    >
      <div className="bv-stage">
        <canvas
          ref={canvas}
          tabIndex={0}
          data-brain=""
          data-regions="on"
          data-pick=""
          role="img"
          aria-label={t("brain.canvas")}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const part = split ? hovered.current : null;
            setTip(
              part
                ? { part, x: e.clientX - r.left, y: e.clientY - r.top }
                : null,
            );
          }}
          onPointerLeave={() => setTip(null)}
          onDoubleClick={() => picked && setFocus(true)}
          onTouchStart={(e) =>
            (swipeFrom.current = e.touches[0]?.clientX ?? null)
          }
          onTouchEnd={(e) => {
            const from = swipeFrom.current;
            swipeFrom.current = null;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - (from ?? 0);
            if (from !== null && Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
          }}
        />
        {focused && scene && (
          <FocusCanvas
            scene={scene}
            onPickAgent={pickAgent}
            onPickPart={(p) => pick(p)}
          />
        )}
        <div className="bv-title">
          <h2 title={name}>{name}</h2>
          {focused && (
            <p>{t("brain.focusTitle", { part: partName(picked, t) })}</p>
          )}
          <p>
            {t(
              focused
                ? "brain.focusHint"
                : split
                  ? "brain.splitHint"
                  : "brain.opening",
            )}
          </p>
        </div>
        {focused && focusData && focusData.hats.length > 0 && (
          <HatLens hats={scene?.hats ?? []} lens={lens} onLens={setLens} />
        )}
        <div className="bv-actions">
          <Button variant="secondary" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
        {tip && data && (
          <div className="bv-tip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
            <strong className={`part-${tip.part}`}>
              {partName(tip.part, t)}
            </strong>
            <span>
              {countText(data[tip.part], t)}
              {data[tip.part].waiting > 0 &&
                ` · ${t("brain.waiting", { count: data[tip.part].waiting })}`}
            </span>
          </div>
        )}
        <div className="bv-legend" aria-label={t("brain.parts")}>
          {PARTS.map((p) => (
            <button
              key={p}
              type="button"
              className={`bv-chip part-${p}`}
              aria-pressed={picked === p}
              onClick={() => (split ? pick(p) : splitTo(true, p))}
            >
              <i aria-hidden="true" />
              <span>{partName(p, t)}</span>
              {data && data[p].waiting > 0 && <em>{data[p].waiting}</em>}
            </button>
          ))}
        </div>
      </div>
      <aside className="bv-panel" aria-live="polite" onScroll={sheet.onScroll}>
        <button type="button" className="bv-grab" {...sheet.handle} />
        {error != null && <Alert tone="error">{errorText(error)}</Alert>}
        {focused ? (
          scene ? (
            <FocusPanel
              part={picked}
              tab={tab}
              onTab={setTab}
              clusters={scene.clusters}
              keepers={scene.keepers}
              hats={scene.hats}
              agents={focusData?.agents ?? []}
              picked={agent}
              onPick={pickAgent}
              onOpen={() =>
                go(
                  picked === "work"
                    ? { page: "board" }
                    : { page: "layer", layer: picked },
                )
              }
              onLeave={() => setFocus(false)}
            />
          ) : (
            <p className="bv-note">{t("brain.readingAgents")}</p>
          )
        ) : (
          <BrainPanel
            data={data && picked ? data[picked] : null}
            intro={data !== null}
            live={live}
            query={query}
            onQuery={setQuery}
            results={results}
            linkOf={linkFor}
            onLink={showLink}
            onItem={(it) =>
              go(
                it.kind === "entry"
                  ? { page: "doc", entryId: it.id }
                  : { page: "board", goal: it.id },
              )
            }
            onOpen={(p) =>
              go(p === "work" ? { page: "board" } : { page: "layer", layer: p })
            }
            onReview={() => go({ page: "approvals" })}
            onFocus={() => setFocus(true)}
          />
        )}
      </aside>
    </div>,
    document.body,
  );
}
