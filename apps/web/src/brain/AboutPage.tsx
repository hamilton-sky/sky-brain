// The About page (D62): the brain whole, as on the sign-in page, with what it is. A click on the
// brain (or Show its parts, for a phone) splits it into its four parts; picking a part brings its
// card into view. Each card carries the sign-in page's guide to that part, and the page ends with
// how the parts connect. It reads nothing and changes nothing.
import { Button, PageHeader } from "panel-frame-ui";
import { useEffect, useRef, useState } from "react";
import { navigate } from "../router.ts";
import { ViewSwitch } from "../ViewSwitch.tsx";
import { AboutTable } from "./AboutTable.tsx";
import { ConnectionList } from "./BrainChips.tsx";
import { PART_NAMES, PARTS, type Part } from "./brainData.ts";
import { ABOUT_BRAIN, ABOUT_RINGS, PART_GUIDE } from "./brainGuide.ts";
import { makeOverlay } from "./brainOverlay.ts";
import { useOverlay } from "./useOverlay.ts";
import "./brain.css";
import "./focus.css";

interface AboutCanvas extends HTMLCanvasElement {
  skyBrain?: {
    highlight: (p: Part | null) => void;
    split: (on: boolean) => void;
  };
  skyBrainOverlay?: ReturnType<typeof makeOverlay>;
}

function PartCard({ part, on }: { part: Part; on: boolean }) {
  const g = PART_GUIDE[part];
  return (
    <article
      id={`about-${part}`}
      className={`ab-guide part-${part}${on ? " ab-on" : ""}`}
    >
      <p className="ab-kind">{g.kind}</p>
      <h3>
        <i className={`bv-dot part-${part}`} aria-hidden="true" />
        {PART_NAMES[part]}
      </h3>
      <p>{g.say}</p>
      <dl>
        {g.facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="ab-example">
        <b>Example:</b> {g.example}
      </p>
      <p className="ab-head">
        <b>In your head: {g.head}.</b> {g.headText}
      </p>
      <Button
        variant="secondary"
        onClick={() =>
          navigate(
            part === "work"
              ? { page: "board" }
              : { page: "layer", layer: part },
          )
        }
      >
        Open {part === "work" ? "the Board" : PART_NAMES[part]}
      </Button>
    </article>
  );
}

type PartsView = "cards" | "table";
const VIEW_KEY = "sky-brain.about-view";

function rememberedView(): PartsView {
  try {
    return localStorage.getItem(VIEW_KEY) === "table" ? "table" : "cards";
  } catch {
    return "cards";
  }
}

export function AboutPage() {
  const [view, setView] = useState<PartsView>(rememberedView);
  const pickView = (v: PartsView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Storage refused: the page opens on cards next time.
    }
  };
  const canvas = useRef<AboutCanvas>(null);
  const [split, setSplit] = useState(false);
  const [picked, setPicked] = useState<Part | null>(null);
  const { overlay, flows, setFlows } = useOverlay();

  const splitTo = (on: boolean) => {
    canvas.current?.skyBrain?.split(on);
    setSplit(on);
    if (!on) {
      setPicked(null);
      setFlows(false);
    }
  };
  const pick = (p: Part) => {
    splitTo(true);
    setPicked(p);
    document
      .getElementById(`about-${p}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.skyBrainOverlay = makeOverlay(() => overlay.current);
    window.skyBrainInit?.(c);
  }, []);
  useEffect(() => {
    canvas.current?.skyBrain?.highlight(picked);
  }, [picked]);

  return (
    <>
      <PageHeader title="About your brain" description={ABOUT_BRAIN} />
      <div className={split ? "ab-stage ab-split" : "ab-stage"}>
        <canvas
          ref={canvas}
          data-brain=""
          data-yaw="1.15"
          data-regions="on"
          data-pick=""
          role="img"
          aria-label="Your brain made of stars. Split, it shows Self-memory in the middle, the Board in front, the Inbox below and the Long-term memory behind."
          onClick={() => !split && splitTo(true)}
        />
        <div className="ab-actions">
          {split && (
            <Button
              variant="secondary"
              aria-pressed={flows}
              onClick={() => setFlows((v) => !v)}
            >
              {flows ? "Hide" : "Connections"}
            </Button>
          )}
          <Button onClick={() => splitTo(!split)}>
            {split ? "Whole brain" : "Show its parts"}
          </Button>
        </div>
      </div>
      <div className="bv-legend ab-legend" aria-label="Parts of the brain">
        {PARTS.map((p) => (
          <button
            key={p}
            type="button"
            className={`bv-chip part-${p}`}
            aria-pressed={picked === p}
            onClick={() => pick(p)}
          >
            <i aria-hidden="true" />
            <span>{PART_NAMES[p]}</span>
          </button>
        ))}
      </div>
      <p className="bv-note ab-rings">{ABOUT_RINGS}</p>
      <div className="ab-views">
        <ViewSwitch
          label="Show the parts as"
          value={view}
          onChange={pickView}
          views={[
            ["cards", "Cards"],
            ["table", "Table"],
          ]}
        />
      </div>
      {view === "cards" ? (
        <div className="ab-grid">
          {PARTS.map((p) => (
            <PartCard key={p} part={p} on={picked === p} />
          ))}
        </div>
      ) : (
        <AboutTable picked={picked} />
      )}
      <div className="ab-flows">
        <ConnectionList />
      </div>
    </>
  );
}
