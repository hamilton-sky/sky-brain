// Connected apps on the Agents page: one tile per app, with the role it acts as and the identity (hat) it
// wears side by side. An app that registers itself (DCR) gets a new client each time it
// connects, so two tiles can share a name; the tile's subtitle tells them apart.
import { Card, Select } from "panel-frame-ui";
import type { AgentProfile, ConnectedApp, Hat } from "./api.ts";

/** The Select values for "no role" and "no hat": ids are uuids, so they never collide. */
const GUEST = "guest";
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
  bindRole: (clientId: string, profileId: string | null) => void;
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
        Each app acts as one role. Pin it to an identity, or let it pick the
        identity that fits each chat.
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
          role and identity.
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
                <Select
                  label="Acts as"
                  value={app.profile_id ?? GUEST}
                  onValueChange={(id) =>
                    props.bindRole(app.client_id, id === GUEST ? null : id)
                  }
                  options={[
                    {
                      value: GUEST,
                      label: "Guest",
                      description: "No role yet",
                    },
                    ...profiles.map((p) => ({
                      value: p.id,
                      label: p.display_name,
                      description: p.kind === "steward" ? "Keeper" : "Worker",
                    })),
                  ]}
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
