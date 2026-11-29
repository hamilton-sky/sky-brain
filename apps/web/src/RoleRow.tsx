// One agent role on the Agents page (D57): Keeper or Worker, a Worker's hat, what it is doing
// now, and its instructions (the template's lines plus its approved skills), folded by default.
import { Badge, Button, Select } from "panel-frame-ui";
import { useEffect, useState } from "react";
import { templateOf } from "@sky-brain/shared/agent-templates";
import { api, type AgentActivity, type AgentProfile, type Hat } from "./api.ts";

/** The Select value for "no hat": ids are uuids, so it never collides. */
const NO_HAT = "none";

export function RoleRow(props: {
  profile: AgentProfile;
  hats: Hat[];
  run: (p: Promise<unknown>) => void;
}) {
  const { profile: p, hats } = props;
  const template = templateOf(p.template ?? p.slug);
  const keeper = p.kind === "steward";
  const [activity, setActivity] = useState<AgentActivity | null>(null);
  useEffect(() => {
    let live = true;
    api.agentActivity(p.id).then(
      (a) => live && setActivity(a),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [p.id]);

  return (
    <div className="role-row">
      <div className="role-row-head">
        <span className="row">
          <strong>{p.display_name}</strong>
          <span className="muted small">{p.slug}</span>
          <Badge tone={keeper ? "accent" : "neutral"}>
            {keeper ? "Keeper" : "Worker"}
          </Badge>
          {activity && activity.doing.length > 0 && (
            <Badge tone="warning">working now</Badge>
          )}
          {activity && activity.waiting > 0 && (
            <span className="muted small">
              {activity.waiting} waiting for you
            </span>
          )}
        </span>
        <Button
          variant="danger"
          className="small-button"
          onClick={() => props.run(api.deleteAgentProfile(p.id))}
        >
          Delete
        </Button>
      </div>
      {template && <p className="muted small">{template.job}</p>}
      {keeper ? (
        <p className="muted small">
          No identity: sees every identity, only proposes.
        </p>
      ) : (
        hats.length > 0 && (
          <Select
            variant="compact"
            label="Identity"
            value={p.hat_id ?? NO_HAT}
            onValueChange={(id) =>
              props.run(api.setProfileHat(p.id, id === NO_HAT ? null : id))
            }
            options={[
              {
                value: NO_HAT,
                label: "No identity",
                description: "Shows under every identity",
              },
              ...hats.map((h) => ({
                value: h.id,
                label: h.name,
                description: "Appears under this identity",
              })),
            ]}
          />
        )
      )}
      {activity && activity.doing.length > 0 && (
        <p className="small">
          Doing now: {activity.doing.map((d) => d.title).join(", ")}
        </p>
      )}
      {(template || (activity && activity.skills.length > 0)) && (
        <details className="role-instructions">
          <summary>Instructions</summary>
          {template && (
            <ol>
              {template.instructions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          )}
          {activity && activity.skills.length > 0 && (
            <>
              <p className="muted small">Skills you approved for it:</p>
              <ul>
                {activity.skills.map((s) => (
                  <li key={s.id}>{s.title}</li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small">
            Made from approved procedural entries tagged for {p.display_name}.
            Only this agent gets them; the Coach proposes changes, you approve.
          </p>
        </details>
      )}
    </div>
  );
}
