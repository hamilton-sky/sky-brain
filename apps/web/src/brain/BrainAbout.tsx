// "About your brain": what the whole brain is before it splits (the sign-in page's story, the four
// parts and how they connect), and the same guide for one part once it is picked.
import { Button } from "panel-frame-ui";
import { PART_NAMES, PARTS, type Part } from "./brainData.ts";
import { ABOUT_BRAIN, ABOUT_RINGS, PART_GUIDE } from "./brainGuide.ts";
import { ConnectionList } from "./BrainChips.tsx";

export function AboutBrain(props: { onSplit: (p: Part | null) => void }) {
  return (
    <div className="bv-panel-body">
      <h3>About your brain</h3>
      <p className="bv-about">{ABOUT_BRAIN}</p>
      <Button onClick={() => props.onSplit(null)}>Split into parts</Button>
      <div className="bv-label">Four parts, like your own brain</div>
      <ul className="ab-parts">
        {PARTS.map((p) => (
          <li key={p}>
            <button
              type="button"
              className={`ab-part part-${p}`}
              onClick={() => props.onSplit(p)}
            >
              <i className={`bv-dot part-${p}`} aria-hidden="true" />
              <span>
                <b>{PART_NAMES[p]}</b>
                <small>
                  {PART_GUIDE[p].kind} · like {PART_GUIDE[p].head.toLowerCase()}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="bv-note">{ABOUT_RINGS}</p>
      <ConnectionList />
    </div>
  );
}

/** The sign-in page's facts for one part, under the part's name in its panel. */
export function PartGuideView({ part }: { part: Part }) {
  const g = PART_GUIDE[part];
  return (
    <details className="ab-guide" open>
      <summary>{g.kind}</summary>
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
    </details>
  );
}
