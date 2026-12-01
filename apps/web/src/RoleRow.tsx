// One agent role on the Agents page (D57): Keeper or Worker, a Worker's hat, what it is doing
// now, and its instructions (the template's lines plus its approved skills), folded by default.
import { Badge, Button, Select } from "panel-frame-ui";
import { useEffect, useState } from "react";
import { templateOf } from "@sky-brain/shared/agent-templates";
import { api, type AgentActivity, type AgentProfile, type Hat } from "./api.ts";
import { useT } from "./i18n/index.ts";
import { roleJob } from "./i18n/names.ts";

/** The Select value for "no hat": ids are uuids, so it never collides. */
const NO_HAT = "none";

export function RoleRow(props: {
  profile: AgentProfile;
  hats: Hat[];
  run: (p: Promise<unknown>) => void;
}) {
  const { profile: p, hats } = props;
  const t = useT();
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
          <strong dir="auto">{p.display_name}</strong>
          <span className="muted small">{p.slug}</span>
          <Badge tone={keeper ? "accent" : "neutral"}>
            {t(keeper ? "roles.keeper" : "roles.worker")}
          </Badge>
          {activity && activity.doing.length > 0 && (
            <Badge tone="warning">{t("roles.workingNow")}</Badge>
          )}
          {activity && activity.waiting > 0 && (
            <span className="muted small">
              {t("roles.waiting", { count: activity.waiting })}
            </span>
          )}
        </span>
        <Button
          variant="danger"
          className="small-button"
          onClick={() => props.run(api.deleteAgentProfile(p.id))}
        >
          {t("roles.delete")}
        </Button>
      </div>
      {template && (
        <p className="muted small">{roleJob(template.slug, template.job, t)}</p>
      )}
      {keeper ? (
        <p className="muted small">{t("roles.keeperNoIdentity")}</p>
      ) : (
        hats.length > 0 && (
          <Select
            variant="compact"
            label={t("roles.identity")}
            value={p.hat_id ?? NO_HAT}
            onValueChange={(id) =>
              props.run(api.setProfileHat(p.id, id === NO_HAT ? null : id))
            }
            options={[
              {
                value: NO_HAT,
                label: t("roles.noIdentity"),
                description: t("roles.noIdentityHint"),
              },
              ...hats.map((h) => ({
                value: h.id,
                label: h.name,
                description: t("roles.underIdentity"),
              })),
            ]}
          />
        )
      )}
      {activity && activity.doing.length > 0 && (
        <p className="small">
          {t("roles.doingNow", {
            list: activity.doing.map((d) => d.title).join(", "),
          })}
        </p>
      )}
      {(template || (activity && activity.skills.length > 0)) && (
        <details className="role-instructions">
          <summary>{t("roles.instructions")}</summary>
          {template && (
            <ol>
              {template.instructions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          )}
          {activity && activity.skills.length > 0 && (
            <>
              <p className="muted small">{t("roles.skills")}</p>
              <ul>
                {activity.skills.map((s) => (
                  <li key={s.id} dir="auto">
                    {s.title}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="muted small">
            {t("roles.skillsNote", { name: p.display_name })}
          </p>
        </details>
      )}
    </div>
  );
}
