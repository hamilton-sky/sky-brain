// The agents page (D25 part 1, D69): name the roles your agents play, and choose which roles each
// connected app may act as. Everything an agent writes then carries its role as its byline.
import {
  Alert,
  Button,
  Card,
  Select,
  Skeleton,
  TextField,
} from "panel-frame-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { FormFooter, useFormSubmit } from "./FormFooter.tsx";
import "./agents.css";
import { ConnectedApps } from "./ConnectedApps.tsx";
import { HatsCard } from "./Hats.tsx";
import { QuickAdd } from "./QuickAdd.tsx";
import { RoleRow } from "./RoleRow.tsx";
import { AGENT_TEMPLATES } from "@sky-brain/shared/agent-templates";
import { api, type AgentProfile, type ConnectedApp, type Hat } from "./api.ts";
import { useT } from "./i18n/index.ts";
import { roleJob, roleName } from "./i18n/names.ts";
import { useErrorText } from "./i18n/errors.ts";
import { SearchTabs, matchesSearch } from "./SearchTabs.tsx";

type AgentTab = "roles" | "identities" | "apps";

export function Agents({
  canManageIdentities,
}: {
  canManageIdentities: boolean;
}) {
  const t = useT();
  const errorText = useErrorText();
  const [data, setData] = useState<{
    profiles: AgentProfile[];
    apps: ConnectedApp[];
    hats: Hat[];
  } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<AgentTab>("roles");
  const [searches, setSearches] = useState<Partial<Record<AgentTab, string>>>(
    {},
  );
  const query = searches[tab] ?? "";
  const loadId = useRef(0);

  const load = useCallback(() => {
    const current = ++loadId.current;
    Promise.all([api.agents(), api.hats()]).then(
      ([agents, hats]) => {
        if (current !== loadId.current) return;
        setData({ ...agents, hats });
        setError(null);
      },
      (e: unknown) => {
        if (current === loadId.current) setError(e);
      },
    );
  }, []);
  useEffect(load, [load]);

  const run = (p: Promise<unknown>) =>
    p.then(load, (e: unknown) => setError(e));

  if (!data) {
    return error != null ? (
      <Alert tone="error">{errorText(error)}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  const unused = AGENT_TEMPLATES.filter(
    (x) => !data.profiles.some((p) => p.slug === x.slug),
  );

  const shownProfiles = data.profiles.filter((profile) =>
    matchesSearch(
      query,
      profile.display_name,
      profile.slug,
      t(profile.kind === "steward" ? "roles.keeper" : "roles.worker"),
      data.hats.find((hat) => hat.id === profile.hat_id)?.name,
    ),
  );
  const disconnect = async (clientId: string) => {
    await api.disconnectApp(clientId);
    setData(
      (current) =>
        current && {
          ...current,
          apps: current.apps.filter((app) => app.client_id !== clientId),
        },
    );
    load();
  };

  return (
    <>
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      <SearchTabs
        tabs={[
          ["roles", t("roles.title")],
          ["identities", t("identities.title")],
          ["apps", t("apps.title")],
        ]}
        tabLabel={t("nav.agents")}
        searchLabel={t(`agents.search.${tab}`)}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setAdding(false);
        }}
        query={query}
        onQueryChange={(next) =>
          setSearches((previous) => ({ ...previous, [tab]: next }))
        }
      >
        {tab === "roles" ? (
          <Card>
            {!adding && (
              <div className="section-head">
                <Button variant="secondary" onClick={() => setAdding(true)}>
                  {t("roles.new")}
                </Button>
              </div>
            )}
            {adding && (
              <NewProfile
                onDone={(created) => {
                  setAdding(false);
                  if (created) load();
                }}
              />
            )}
            {shownProfiles.length === 0 && (
              <p className="muted" role="status">
                {t(query.trim() ? "agents.noMatches" : "roles.none")}
              </p>
            )}
            {shownProfiles.map((p) => (
              <RoleRow
                key={p.id}
                profile={p}
                hats={data.hats}
                run={(x) => void run(x)}
              />
            ))}
            {!query.trim() && (
              <QuickAdd
                items={unused.map((x) => ({
                  key: x.slug,
                  label: roleName(x.slug, x.name, t),
                  hint: roleJob(x.slug, x.job, t),
                }))}
                onAdd={(slug) => {
                  const x = unused.find((y) => y.slug === slug);
                  if (x)
                    void run(
                      api.createAgentProfile(x.slug, x.name, x.kind, {
                        template: x.slug,
                      }),
                    );
                }}
              />
            )}
          </Card>
        ) : tab === "identities" ? (
          <HatsCard
            hats={data.hats}
            onChange={load}
            canManage={canManageIdentities}
            query={query}
          />
        ) : (
          <ConnectedApps
            apps={data.apps}
            query={query}
            onDisconnect={disconnect}
            profiles={data.profiles}
            hats={data.hats}
            setRoles={(id, roles) => void run(api.setAppRoles(id, roles))}
            bindHat={
              canManageIdentities
                ? (id, hat) => void run(api.bindHat(id, hat))
                : undefined
            }
          />
        )}
      </SearchTabs>
    </>
  );
}

function NewProfile(props: { onDone: (created: boolean) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [kind, setKind] = useState<AgentProfile["kind"]>("worker");
  const { busy, error, submit } = useFormSubmit();
  return (
    <form
      className="form"
      onSubmit={(e) =>
        submit(e, () =>
          api
            .createAgentProfile(slug, name, kind)
            .then(() => props.onDone(true)),
        )
      }
    >
      <TextField
        label={t("common.name")}
        autoFocus
        required
        maxLength={60}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setSlug(
            e.target.value
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^[^a-z]+|-+$/g, "")
              .slice(0, 24),
          );
        }}
      />
      <TextField
        label={t("roles.shortId")}
        required
        maxLength={24}
        pattern="[a-z][a-z0-9-]*"
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
      />
      <Select
        label={t("roles.kind")}
        value={kind}
        onValueChange={(v) => setKind(v as AgentProfile["kind"])}
        options={[
          {
            value: "worker",
            label: t("roles.worker"),
            description: t("roles.workerHint"),
          },
          {
            value: "steward",
            label: t("roles.keeper"),
            description: t("roles.keeperHint"),
          },
        ]}
      />
      <FormFooter
        error={error}
        submitLabel={t("common.create")}
        disabled={busy || !name.trim() || !slug}
        onCancel={() => props.onDone(false)}
      />
    </form>
  );
}
