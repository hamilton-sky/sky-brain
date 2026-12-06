// Connected apps on the Agents page: one tile per app, with the roles it may act as (D69) and the
// identity (hat) it wears side by side. One role is a fixed role; several are the roles its writes
// are signed with, one per write; none lets it take any of your roles. An app that registers itself (DCR) gets a new client each time it
// connects, so two tiles can share a name; the tile's subtitle tells them apart.
import { Button, Card, ConfirmDialog, Select } from "panel-frame-ui";
import { useRef, useState } from "react";
import type { AgentProfile, ConnectedApp, Hat } from "./api.ts";
import { useT } from "./i18n/index.ts";
import { useErrorText } from "./i18n/errors.ts";
import { matchesSearch } from "./SearchTabs.tsx";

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

function connectionSuffix(app: ConnectedApp): string {
  return app.client_id.slice(-6);
}

export function ConnectedApps(props: {
  apps: ConnectedApp[];
  query: string;
  onDisconnect: (clientId: string) => Promise<void>;
  profiles: AgentProfile[];
  hats: Hat[];
  setRoles: (clientId: string, profileIds: string[]) => void;
  bindHat?: (clientId: string, hatId: string | null) => void;
}) {
  const { apps, profiles, hats, bindHat, query, onDisconnect } = props;
  const t = useT();
  const errorText = useErrorText();
  const listRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<ConnectedApp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const visible = apps.filter((app) =>
    matchesSearch(
      query,
      appLabel(app),
      app.client_id,
      hats.find((hat) => hat.id === app.hat_id)?.name,
      ...profiles
        .filter((profile) => app.profile_ids.includes(profile.id))
        .map((profile) => profile.display_name),
    ),
  );

  async function disconnect(clientId: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onDisconnect(clientId);
      setTarget(null);
      requestAnimationFrame(() => listRef.current?.focus());
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="app-tiles" ref={listRef} tabIndex={-1}>
        {visible.length === 0 && (
          <p className="muted" role="status">
            {t(query.trim() ? "agents.noMatches" : "apps.none")}
          </p>
        )}
        {visible.map((app) => {
          const name = appLabel(app);
          const host = appHost(app);
          const id = connectionSuffix(app);
          const hat = hats.find((hat) => hat.id === app.hat_id);
          return (
            <section key={app.client_id} className="app-tile">
              <header className="app-tile-head">
                <span className="app-avatar" aria-hidden="true">
                  {name.slice(0, 1).toUpperCase()}
                </span>
                <span className="app-tile-name">
                  <strong dir="auto">{name}</strong>
                  <span className="muted small" title={app.client_id}>
                    {host && host !== name && (
                      <>
                        <bdi>{host}</bdi>
                        {" · "}
                      </>
                    )}
                    {t("apps.connection", { id })}
                  </span>
                </span>
                <Button
                  variant="quiet"
                  className="app-disconnect"
                  aria-label={t("apps.disconnectConnection", { name, id })}
                  onClick={() => {
                    setError(null);
                    setTarget(app);
                  }}
                >
                  {t("apps.disconnect")}
                </Button>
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
      <ConfirmDialog
        open={target !== null}
        title={
          target
            ? t("apps.disconnectTitle", { name: appLabel(target) })
            : t("apps.disconnect")
        }
        description={
          target && (
            <>
              <span className="app-disconnect-detail" title={target.client_id}>
                {t("apps.connection", { id: connectionSuffix(target) })}
              </span>
              <span className="app-disconnect-detail">
                {t("apps.disconnectScope")}
              </span>
              {error != null && (
                <span className="app-disconnect-detail" role="alert">
                  {errorText(error)}
                </span>
              )}
            </>
          )
        }
        onOpenChange={(open) => {
          if (!open && !busy) setTarget(null);
        }}
        confirmLabel={t(busy ? "apps.disconnecting" : "apps.disconnect")}
        cancelLabel={t("common.cancel")}
        confirmDisabled={busy}
        cancelDisabled={busy}
        aria-busy={busy}
        onConfirm={() => {
          if (target) void disconnect(target.client_id);
        }}
      />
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
