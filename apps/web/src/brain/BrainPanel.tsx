// The brain view's right panel for the picked part: what it is for, what waits for the person,
// the agents that work in it, and what it holds, with a search over that part only.
import { Button } from "panel-frame-ui";
import type { ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { useAgo } from "../i18n/time.ts";
import type { Part, PartData, PartItem, PartLink } from "./brainData.ts";
import { FLOWS } from "./brainOverlay.ts";
import {
  doesText,
  linkText,
  metaText,
  openText,
  partName,
} from "./brainText.ts";
import type { LiveFlow } from "./liveFlows.ts";

const CHEVRON = (
  <svg viewBox="0 0 16 16" aria-hidden="true" className="bv-chevron flip-rtl">
    <path d="M6 3l5 5-5 5" />
  </svg>
);

function Agents({ data }: { data: PartData }): ReactNode {
  const t = useT();
  const ago = useAgo();
  if (data.part === "core") {
    return <p className="bv-note">{t("brain.coreAgents")}</p>;
  }
  if (data.agents.length === 0) {
    return <p className="bv-note">{t("brain.noAgents")}</p>;
  }
  const now = Date.now();
  return (
    <ul className="bv-agents">
      {data.agents.map((a) => (
        <li key={a.id} className={a.activeNow ? "live" : undefined}>
          <span className="bv-avatar" aria-hidden="true">
            {a.label.slice(0, 2).toUpperCase()}
          </span>
          <span>
            {a.label}
            <small>{doesText(a, t, (iso) => ago(iso, now))}</small>
            {a.activeNow && (
              <em className="bv-live">{t("brain.workingHere")}</em>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function BrainPanel(props: {
  data: PartData | null;
  /** Shown when nothing is picked yet. */
  intro: boolean;
  /** What moves between the parts now (the live arrows), shown with the intro. */
  live: LiveFlow[];
  query: string;
  onQuery: (q: string) => void;
  /** Search results for the query, or null while there is none. */
  results: PartItem[] | null;
  linkOf: (item: PartItem) => PartLink | null;
  onLink: (link: PartLink | null) => void;
  onItem: (item: PartItem) => void;
  onOpen: (part: Part) => void;
  onReview: () => void;
  /** Zooms into this part: Focus mode. */
  onFocus: () => void;
}) {
  const t = useT();
  const d = props.data;
  if (!d) {
    return (
      <div className="bv-panel-body">
        <h3>{t(props.intro ? "brain.pick" : "brain.reading")}</h3>
        <p className="bv-about">{t("brain.intro")}</p>
        {props.live.length > 0 && (
          <div className="bv-flows">
            <h4>{t("brain.moving")}</h4>
            <ol style={{ listStyle: "none", paddingInlineStart: 0 }}>
              {props.live.map((l) => {
                const fl = FLOWS[l.i]!;
                return (
                  <li key={l.i} className={`part-${fl.to}`}>
                    <b>
                      {partName(fl.from, t)} <span className="flip-rtl">→</span>{" "}
                      {partName(fl.to, t)}
                    </b>
                    <small>{l.text}</small>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    );
  }
  const items = props.results ?? d.items.slice(0, 8);
  const name = partName(d.part, t);
  return (
    <div className="bv-panel-body" onPointerLeave={() => props.onLink(null)}>
      <div className="fp-head">
        <h3>
          <i className={`bv-dot part-${d.part}`} aria-hidden="true" />
          {name}
        </h3>
        <Button onClick={props.onFocus} title={t("brain.zoom")}>
          {t("brain.focus")}
        </Button>
      </div>
      <p className="bv-about">{t(`partAbout.${d.part}`)}</p>
      {d.waiting > 0 && (
        <div className="bv-needs">
          <span>
            <strong>{t("brain.waiting", { count: d.waiting })}</strong>
            <small>{t("brain.askedYou")}</small>
          </span>
          <Button onClick={props.onReview}>{t("brain.review")}</Button>
        </div>
      )}
      <div className="bv-label">{t("brain.agentsHere")}</div>
      <Agents data={d} />
      <div className="bv-label">{t("brain.holds")}</div>
      <label className="bv-search">
        <span className="bv-sr">{t("brain.search", { part: name })}</span>
        <input
          id="brain-search"
          type="search"
          placeholder={t("brain.search", { part: name })}
          value={props.query}
          onChange={(e) => props.onQuery(e.target.value)}
        />
      </label>
      {items.length === 0 ? (
        <p className="bv-note">
          {props.query
            ? t("brain.noMatch", { part: name, query: props.query })
            : t("brain.empty", { part: name })}
        </p>
      ) : (
        <ul className="bv-items">
          {items.map((it) => {
            const link = props.linkOf(it);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  className="bv-item"
                  onClick={() => props.onItem(it)}
                  onPointerEnter={() => props.onLink(link)}
                  onFocus={() => props.onLink(link)}
                >
                  <span>
                    <bdi>{it.title}</bdi>
                    <small>{metaText(it, t)}</small>
                    {link && (
                      <small
                        className={`bv-link part-${link.from === d.part ? link.to : link.from}`}
                      >
                        ↔ {linkText(link, t)}
                      </small>
                    )}
                  </span>
                  {CHEVRON}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="secondary" onClick={() => props.onOpen(d.part)}>
        {openText(d.part, t)}
      </Button>
    </div>
  );
}
