// Focus mode's right panel (BRAIN-MODEL.md part 8, D59), in three tabs: the focused part (what
// it holds by memory type, its Keepers, its Workers by hat), every agent, and the agent picked on
// the drawing, with what it is doing now and its instructions folded away.
import { Badge, Button } from "panel-frame-ui";
import { PART_ABOUT, PART_NAMES, type Part } from "./brainData.ts";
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
          {a.name}
          <small>
            {isLive(a)
              ? `Working on “${a.activity!.doing[0]!.title}”`
              : (a.job ?? (a.kind === "keeper" ? "Keeper" : "Worker"))}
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
  return (
    <>
      <p className="bv-about">{PART_ABOUT[part]}</p>
      <div className="bv-label">
        {part === "work" ? "Newest goals" : "What it holds, by memory type"}
      </div>
      {props.clusters.length === 0 ? (
        <p className="bv-note">Nothing here yet.</p>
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
      <div className="bv-label">Keepers of this part</div>
      {part === "core" ? (
        <p className="bv-note">
          None: only you write Self-memory, and every agent reads it first.
        </p>
      ) : props.keepers.length === 0 ? (
        <p className="bv-note">
          No Keeper yet. Add one from a template on the Agents page.
        </p>
      ) : (
        <ul className="bv-agents">
          {props.keepers.map((a) => (
            <AgentLine key={a.id} a={a} onPick={props.onPick} />
          ))}
        </ul>
      )}
      <div className="bv-label">Workers, by identity</div>
      {props.hats.length === 0 ? (
        <p className="bv-note">
          No identities yet. Make one on the Agents page.
        </p>
      ) : (
        props.hats.map((h) => (
          <div key={h.id} className="fp-hat">
            <strong>
              <i style={{ background: h.hue }} aria-hidden="true" />
              {h.name}
            </strong>
            {h.workers.length === 0 ? (
              <p className="bv-note">
                {part === "core"
                  ? "Workers read Self-memory but never write it."
                  : "No Workers under this identity."}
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
        Open {part === "work" ? "the Board" : PART_NAMES[part]}
      </Button>
    </>
  );
}

function AgentTab(props: { a: FocusAgent | null; hatName: string | null }) {
  const a = props.a;
  if (!a) {
    return (
      <p className="bv-note">
        Click a Keeper on the inner orbit or a Worker on an identity to see it
        here.
      </p>
    );
  }
  const act = a.activity;
  return (
    <>
      <div className="fp-who">
        <span className="bv-avatar" aria-hidden="true">
          {a.initials}
        </span>
        <span>
          <strong>{a.name}</strong>
          <small>
            {a.kind === "keeper"
              ? `Keeper of ${a.part ? PART_NAMES[a.part] : "the brain"}, no identity`
              : `Worker${props.hatName ? ` under ${props.hatName}` : ", no identity yet"}`}
          </small>
        </span>
        {isLive(a) && <Badge tone="warning">working now</Badge>}
      </div>
      {a.job && <p className="bv-about">{a.job}</p>}
      <div className="bv-label">Doing now</div>
      {act && act.doing.length > 0 ? (
        <ul className="fp-doing">
          {act.doing.map((d) => (
            <li key={d.task_id}>{d.title}</li>
          ))}
        </ul>
      ) : (
        <p className="bv-note">Not holding a task.</p>
      )}
      {act && act.waiting > 0 && (
        <p className="bv-note">{act.waiting} of its proposals wait for you.</p>
      )}
      <details className="fp-instructions">
        <summary>
          Instructions ({a.instructions.length}
          {act && act.skills.length > 0 && ` + ${act.skills.length} skills`})
        </summary>
        {a.instructions.length > 0 ? (
          <ol>
            {a.instructions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        ) : (
          <p className="bv-note">
            No template, so no fixed lines: only the skills you approve.
          </p>
        )}
        {act && act.skills.length > 0 && (
          <>
            <p className="bv-note">Skills you approved for it:</p>
            <ul>
              {act.skills.map((s) => (
                <li key={s.id}>{s.title}</li>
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
  const picked = props.agents.find((a) => a.id === props.picked) ?? null;
  const hatName = props.hats.find((h) => h.id === picked?.hatId)?.name ?? null;
  const tabs: [FocusTab, string][] = [
    ["part", PART_NAMES[props.part]],
    ["agents", "Agents"],
    ["agent", picked ? picked.name : "Agent"],
  ];
  return (
    <div className="bv-panel-body">
      <div className="fp-head">
        <h3>
          <i className={`bv-dot part-${props.part}`} aria-hidden="true" />
          {PART_NAMES[props.part]}
        </h3>
        <Button variant="secondary" onClick={props.onLeave}>
          Whole brain
        </Button>
      </div>
      <div className="fp-tabs" role="tablist" aria-label="Focus panel">
        {tabs.map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={props.tab === t}
            onClick={() => props.onTab(t)}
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
            <p className="bv-note">
              No agents yet. Add Keepers and Workers on the Agents page.
            </p>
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
