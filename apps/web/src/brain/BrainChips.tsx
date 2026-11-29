// Two small pieces of the brain view: the hat lens chips over the Focus drawing, and the list
// that names each connection when Connections is on (the drawing numbers its arrows to match).
import type { FocusHat } from "./focusModel.ts";
import { FLOWS } from "./brainOverlay.ts";
import { PART_NAMES } from "./brainData.ts";

export function HatLens(props: {
  hats: FocusHat[];
  lens: string | null;
  onLens: (id: string | null) => void;
}) {
  return (
    <div className="fp-lens" aria-label="Identity lens">
      {[null, ...props.hats].map((h) => (
        <button
          key={h?.id ?? "all"}
          type="button"
          className="bv-chip"
          aria-pressed={props.lens === (h?.id ?? null)}
          onClick={() => props.onLens(h?.id ?? null)}
        >
          {h && <i aria-hidden="true" style={{ background: h.hue }} />}
          {h ? h.name : "All identities"}
        </button>
      ))}
    </div>
  );
}

export function ConnectionList() {
  return (
    <div className="bv-panel-body bv-flows">
      <h3>How the parts connect</h3>
      <ol>
        {FLOWS.map((f, i) => (
          <li key={i}>
            <b className={`part-${f.from}`}>{PART_NAMES[f.from]}</b> →{" "}
            <b className={`part-${f.to}`}>{PART_NAMES[f.to]}</b>
            <small>{f.label}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
