// Focus mode's right panel (BRAIN-MODEL.md part 8, D59), in three tabs: the focused part (what
// it holds by memory type, its Keepers, its Workers by hat), every agent, and the agent picked on
// the drawing, with what it is doing now and its instructions folded away.
import { Badge, Button } from "panel-frame-ui";
import { useT } from "../i18n/index.ts";
import { roleJob } from "../i18n/names.ts";
import type { Part } from "./brainData.ts";
import { openText, partName } from "./brainText.ts";
import {
  isLive,
  type Cluster,
  type FocusAgent,
  type FocusHat,
} from "./focusModel.ts";

export type FocusTab = "part" | "agents" | "agent";

function AgentLine(props: {
  a: FocusAgent;
  hue?: string;
  onPick: (id: string) => void;
}) {
  const { a } = props;
  const t = useT();
  return (
    <li className={isLive(a) ? "live" : undefined}>
      <button
        type="button"
        className="fp-agent"
        onClick={() => props.onPick(a.id)}
      >
        <span
          className="bv-avatar"
          aria-hidden="true"
          style={props.hue ? { borderColor: props.hue } : undefined}
        >
          {a.initials}
        </span>
        <span>
          <bdi>{a.name}</bdi>
          <small>
            {isLive(a)
              ? t("brain.workingOn", { task: a.activity!.doing[0]!.title })
              : a.job
                ? roleJob(a.template ?? "", a.job, t)
                : t(a.kind === "keeper" ? "focus.keeper" : "focus.worker")}
          </small>
        </span>
      </button>
    </li>
  );
}

function PartTab(props: {
  part: Part;
  clusters: Cluster[];
  keepers: FocusAgent[];
  hats: FocusHat[];
  onPick: (id: string) => void;
  onOpen: () => void;
}) {
  const { part } = props;
  const t = useT();
  return (
    <>
      <p className="bv-about">{t(`partAbout.${part}`)}</p>
      <div className="bv-label">
        {t(part === "work" ? "focus.newestGoals" : "focus.byType")}
      </div>
      {props.clusters.length === 0 ? (
        <p className="bv-note">{t("focus.nothing")}</p>
      ) : (
        <ul className="fp-clusters">
          {props.clusters.map((c) => (
            <li key={c.key}>
              <i style={{ background: c.hue }} aria-hidden="true" />
              <span>{c.label}</span>
              <b>{c.count}</b>
            </li>
          ))}
        </ul>
      )}
      <div className="bv-label">{t("focus.keepersHere")}</div>
      {part === "core" ? (
        <p className="bv-note">{t("focus.coreKeepers")}</p>
      ) : props.keepers.length === 0 ? (
        <p className="bv-note">{t("focus.noKeeper")}</p>
      ) : (
        <ul className="bv-agents">
          {props.keepers.map((a) => (
            <AgentLine key={a.id} a={a} onPick={props.onPick} />
          ))}
        </ul>
      )}
      <div className="bv-label">{t("focus.workers")}</div>
      {props.hats.length === 0 ? (
        <p className="bv-note">{t("focus.noIdentities")}</p>
      ) : (
        props.hats.map((h) => (
          <div key={h.id} className="fp-hat">
            <strong>
              <i style={{ background: h.hue }} aria-hidden="true" />
              <bdi>{h.name}</bdi>
            </strong>
            {h.workers.length === 0 ? (
              <p className="bv-note">
                {t(part === "core" ? "focus.coreWorkers" : "focus.noWorkers")}
              </p>
            ) : (
              <ul className="bv-agents">
                {h.workers.map((a) => (
                  <AgentLine
                    key={a.id}
                    a={a}
                    hue={h.hue}
                    onPick={props.onPick}
                  />
                ))}
              </ul>
            )}
          </div>
        ))
      )}
      <Button variant="secondary" onClick={props.onOpen}>
        {openText(part, t)}
      </Button>
    </>
  );
}

function AgentTab(props: { a: FocusAgent | null; hatName: string | null }) {
  const a = props.a;
  const t = useT();
  if (!a) {
    return <p className="bv-note">{t("focus.pickAgent")}</p>;
  }
  const act = a.activity;
  return (
    <>
      <div className="fp-who">
        <span className="bv-avatar" aria-hidden="true">
          {a.initials}
        </span>
        <span>
          <strong dir="auto">{a.name}</strong>
          <small>
            {a.kind === "keeper"
              ? a.part
                ? t("focus.keeperOf", { part: partName(a.part, t) })
                : t("focus.keeperOfBrain")
              : props.hatName
                ? t("focus.workerUnder", { identity: props.hatName })
                : t("focus.workerNone")}
          </small>
        </span>
        {isLive(a) && <Badge tone="warning">{t("focus.workingNow")}</Badge>}
      </div>
      {a.job && (
        <p className="bv-about">{roleJob(a.template ?? "", a.job, t)}</p>
      )}
      <div className="bv-label">{t("focus.doingNow")}</div>
      {act && act.doing.length > 0 ? (
        <ul className="fp-doing">
          {act.doing.map((d) => (
            <li key={d.task_id} dir="auto">
              {d.title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="bv-note">{t("focus.idle")}</p>
      )}
      {act && act.waiting > 0 && (
        <p className="bv-note">
          {t("focus.proposalsWait", { count: act.waiting })}
        </p>
      )}
      <details className="fp-instructions">
        <summary>
          {act && act.skills.length > 0
            ? t("focus.instructionsSkills", {
                count: a.instructions.length,
                skills: act.skills.length,
              })
            : t("focus.instructions", { count: a.instructions.length })}
        </summary>
        {a.instructions.length > 0 ? (
          <ol>
            {a.instructions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        ) : (
          <p className="bv-note">{t("focus.noTemplate")}</p>
        )}
        {act && act.skills.length > 0 && (
          <>
            <p className="bv-note">{t("roles.skills")}</p>
            <ul>
              {act.skills.map((s) => (
                <li key={s.id} dir="auto">
                  {s.title}
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
    </>
  );
}

export function FocusPanel(props: {
  part: Part;
  tab: FocusTab;
  onTab: (t: FocusTab) => void;
  clusters: Cluster[];
  keepers: FocusAgent[];
  hats: FocusHat[];
  agents: FocusAgent[];
  picked: string | null;
  onPick: (id: string) => void;
  onOpen: () => void;
  onLeave: () => void;
}) {
  const t = useT();
  const picked = props.agents.find((a) => a.id === props.picked) ?? null;
  const hatName = props.hats.find((h) => h.id === picked?.hatId)?.name ?? null;
  const tabs: [FocusTab, string][] = [
    ["part", partName(props.part, t)],
    ["agents", t("focus.agents")],
    ["agent", picked ? picked.name : t("focus.agent")],
  ];
  return (
    <div className="bv-panel-body">
      <div className="fp-head">
        <h3>
          <i className={`bv-dot part-${props.part}`} aria-hidden="true" />
          {partName(props.part, t)}
        </h3>
        <Button variant="secondary" onClick={props.onLeave}>
          {t("brain.wholeBrain")}
        </Button>
      </div>
      <div className="fp-tabs" role="tablist" aria-label={t("focus.panel")}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={props.tab === id}
            onClick={() => props.onTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="bv-panel-body">
        {props.tab === "part" && (
          <PartTab
            part={props.part}
            clusters={props.clusters}
            keepers={props.keepers}
            hats={props.hats}
            onPick={props.onPick}
            onOpen={props.onOpen}
          />
        )}
        {props.tab === "agents" &&
          (props.agents.length === 0 ? (
            <p className="bv-note">{t("focus.noAgents")}</p>
          ) : (
            <ul className="bv-agents">
              {props.agents.map((a) => (
                <AgentLine key={a.id} a={a} onPick={props.onPick} />
              ))}
            </ul>
          ))}
        {props.tab === "agent" && <AgentTab a={picked} hatName={hatName} />}
      </div>
    </div>
  );
}
