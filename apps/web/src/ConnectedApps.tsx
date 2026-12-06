// Connected apps on the Agents page: one tile per app, with the roles it may act as (D69) and the
// identity (hat) it wears side by side. One role is a fixed role; several are the roles its writes
// are signed with, one per write; none lets it take any of your roles. An app that registers itself (DCR) gets a new client each time it
// connects, so two tiles can share a name; the tile's subtitle tells them apart.
import { Card, Select } from "panel-frame-ui";
import type { AgentProfile, ConnectedApp, Hat } from "./api.ts";
import { useT, type T } from "./i18n/index.ts";

/** The Select value for "no hat": ids are uuids, so it never collides. */
const ANY_HAT = "any";

function appLabel(app: ConnectedApp): string {
  if (app.name) return app.name;
  return appHost(app) ?? app.client_id;
}

function appHost(app: ConnectedApp): string | null {
  try {
    return new URL(app.client_id).host;
  } catch {
    return null;
  }
}

/** A host for apps with a client document, else the end of the client id. */
function appSubtitle(
  app: ConnectedApp,
  sameName: boolean,
  t: T,
): string | null {
  const host = appHost(app);
  if (host) return host;
  if (!sameName) return null;
  return t("apps.connection", { id: app.client_id.slice(-6) });
}

export function ConnectedApps(props: {
  apps: ConnectedApp[];
  profiles: AgentProfile[];
  hats: Hat[];
  setRoles: (clientId: string, profileIds: string[]) => void;
  bindHat?: (clientId: string, hatId: string | null) => void;
}) {
  const { apps, profiles, hats, bindHat } = props;
  const t = useT();
  const count = (name: string) =>
    apps.filter((a) => appLabel(a) === name).length;
  const doubled = apps.some((a) => count(appLabel(a)) > 1);
  return (
    <Card>
      <h2>{t("apps.title")}</h2>
      <p className="muted">{t("apps.about")}</p>
      {apps.length === 0 && <p className="muted">{t("apps.none")}</p>}
      {doubled && <p className="muted small">{t("apps.doubled")}</p>}
      <div className="app-tiles">
        {apps.map((app) => {
          const name = appLabel(app);
          const sub = appSubtitle(app, count(name) > 1, t);
          const hat = hats.find((hat) => hat.id === app.hat_id);
          return (
            <section key={app.client_id} className="app-tile">
              <header className="app-tile-head">
                <span className="app-avatar" aria-hidden="true">
                  {name.slice(0, 1).toUpperCase()}
                </span>
                <span className="app-tile-name">
                  <strong>{name}</strong>
                  {sub && <span className="muted small">{sub}</span>}
                </span>
              </header>
              <div className="app-tile-fields">
                <AppRoles
                  app={app}
                  profiles={profiles}
                  onChange={(ids) => props.setRoles(app.client_id, ids)}
                />
                {hats.length > 0 && bindHat && (
                  <Select
                    label={t("roles.identity")}
                    value={app.hat_id ?? ANY_HAT}
                    onValueChange={(id) =>
                      bindHat(app.client_id, id === ANY_HAT ? null : id)
                    }
                    options={[
                      {
                        value: ANY_HAT,
                        label: t("apps.perChat"),
                        description: t("apps.perChatHint"),
                      },
                      ...hats.map((h) => ({
                        value: h.id,
                        label: t("apps.always", { name: h.name }),
                        description: t("apps.alwaysHint"),
                      })),
                    ]}
                  />
                )}
                {!bindHat && hat && (
                  <p className="muted small">
                    {t("apps.always", { name: hat.name })}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

/** "Acts as": a toggle chip per role, and a line saying what the pick means. */
function AppRoles(props: {
  app: ConnectedApp;
  profiles: AgentProfile[];
  onChange: (profileIds: string[]) => void;
}) {
  const { app, profiles } = props;
  const t = useT();
  const on = new Set(app.profile_ids);
  const picked = profiles.filter((p) => on.has(p.id));
  const toggle = (id: string) =>
    props.onChange(
      on.has(id)
        ? app.profile_ids.filter((x) => x !== id)
        : [...app.profile_ids, id],
    );
  const meaning =
    picked.length === 0
      ? t("apps.guest")
      : picked.length === 1
        ? t("apps.alwaysRole", { name: picked[0]!.display_name })
        : t("apps.worksAs", {
            list: picked.map((p) => p.display_name).join(", "),
          });
  return (
    <fieldset className="app-roles">
      <legend>{t("apps.actsAs")}</legend>
      {profiles.length === 0 ? (
        <p className="muted small">{t("apps.addRoleFirst")}</p>
      ) : (
        <div className="app-role-chips">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              className="mt-chip mt-all role-chip"
              aria-pressed={on.has(p.id)}
              onClick={() => toggle(p.id)}
              title={t(p.kind === "steward" ? "roles.keeper" : "roles.worker")}
            >
              {on.has(p.id) && <span aria-hidden="true">✓</span>}
              <bdi>{p.display_name}</bdi>
            </button>
          ))}
        </div>
      )}
      <p className="muted small">{meaning}</p>
    </fieldset>
  );
}
