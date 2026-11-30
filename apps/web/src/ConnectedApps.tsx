// Connected apps on the Agents page: one tile per app, with the roles it may act as (D69) and the
// identity (hat) it wears side by side. One role is a fixed role; several are the roles its writes
// are signed with, one per write; none lets it take any of your roles. An app that registers itself (DCR) gets a new client each time it
// connects, so two tiles can share a name; the tile's subtitle tells them apart.
import { Card, Select } from "panel-frame-ui";
import type { AgentProfile, ConnectedApp, Hat } from "./api.ts";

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
function appSubtitle(app: ConnectedApp, sameName: boolean): string | null {
  const host = appHost(app);
  if (host) return host;
  if (!sameName) return null;
  return `Connection …${app.client_id.slice(-6)}`;
}

export function ConnectedApps(props: {
  apps: ConnectedApp[];
  profiles: AgentProfile[];
  hats: Hat[];
  setRoles: (clientId: string, profileIds: string[]) => void;
  bindHat: (clientId: string, hatId: string | null) => void;
}) {
  const { apps, profiles, hats } = props;
  const count = (name: string) =>
    apps.filter((a) => appLabel(a) === name).length;
  const doubled = apps.some((a) => count(appLabel(a)) > 1);
  return (
    <Card>
      <h2>Connected apps</h2>
      <p className="muted">
        Pick the roles each app may act as. With several, every write is signed
        by the role that did it, like Librarian · claude.ai. Pin an identity, or
        let the app pick the one that fits each chat.
      </p>
      {apps.length === 0 && (
        <p className="muted">
          No app is connected yet. Add sky-brain as a connector in claude.ai or
          Claude Code first.
        </p>
      )}
      {doubled && (
        <p className="muted small">
          An app listed twice connected twice. Each connection keeps its own
          roles and identity.
        </p>
      )}
      <div className="app-tiles">
        {apps.map((app) => {
          const name = appLabel(app);
          const sub = appSubtitle(app, count(name) > 1);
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
                {hats.length > 0 && (
                  <Select
                    label="Identity"
                    value={app.hat_id ?? ANY_HAT}
                    onValueChange={(id) =>
                      props.bindHat(app.client_id, id === ANY_HAT ? null : id)
                    }
                    options={[
                      {
                        value: ANY_HAT,
                        label: "Picks per chat",
                        description:
                          "The agent chooses the identity that fits, or asks",
                      },
                      ...hats.map((h) => ({
                        value: h.id,
                        label: `Always ${h.name}`,
                        description: "Never sees your other identities",
                      })),
                    ]}
                  />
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
      ? "Guest: it may take any of your roles, and signs each write with the one it names."
      : picked.length === 1
        ? `Always ${picked[0]!.display_name}: every write is signed that way.`
        : `Works as ${picked.map((p) => p.display_name).join(", ")}: each write is signed by the role doing it.`;
  return (
    <fieldset className="app-roles">
      <legend>Acts as</legend>
      {profiles.length === 0 ? (
        <p className="muted small">Add a role above first.</p>
      ) : (
        <div className="app-role-chips">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              className="mt-chip mt-all role-chip"
              aria-pressed={on.has(p.id)}
              onClick={() => toggle(p.id)}
              title={p.kind === "steward" ? "Keeper" : "Worker"}
            >
              {on.has(p.id) && <span aria-hidden="true">✓</span>}
              {p.display_name}
            </button>
          ))}
        </div>
      )}
      <p className="muted small">{meaning}</p>
    </fieldset>
  );
}
