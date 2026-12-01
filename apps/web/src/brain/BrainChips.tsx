// Two small pieces of the brain view: the hat lens chips over the Focus drawing, and the list
// that names each connection when Connections is on (the drawing numbers its arrows to match).
import type { FocusHat } from "./focusModel.ts";
import { useT } from "../i18n/index.ts";
import { FLOWS } from "./brainOverlay.ts";
import { partName } from "./brainText.ts";

export function HatLens(props: {
  hats: FocusHat[];
  lens: string | null;
  onLens: (id: string | null) => void;
}) {
  const t = useT();
  return (
    <div className="fp-lens" aria-label={t("focus.lens")}>
      {[null, ...props.hats].map((h) => (
        <button
          key={h?.id ?? "all"}
          type="button"
          className="bv-chip"
          aria-pressed={props.lens === (h?.id ?? null)}
          onClick={() => props.onLens(h?.id ?? null)}
        >
          {h && <i aria-hidden="true" style={{ background: h.hue }} />}
          {h ? h.name : t("focus.allIdentities")}
        </button>
      ))}
    </div>
  );
}

export function ConnectionList() {
  const t = useT();
  return (
    <div className="bv-panel-body bv-flows">
      <h3>{t("about.connect")}</h3>
      <ol>
        {FLOWS.map((f, i) => (
          <li key={i}>
            <b className={`part-${f.from}`}>{partName(f.from, t)}</b>{" "}
            <span className="flip-rtl">→</span>{" "}
            <b className={`part-${f.to}`}>{partName(f.to, t)}</b>
            <small>{t(f.label)}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
