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
import { useCallback, useEffect, useState } from "react";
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

  const load = useCallback(() => {
    Promise.all([api.agents(), api.hats()]).then(
      ([agents, hats]) => setData({ ...agents, hats }),
      (e: unknown) => setError(e),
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

  return (
    <>
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      <Card>
        <div className="section-head">
          <h2>{t("roles.title")}</h2>
          {!adding && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              {t("roles.new")}
            </Button>
          )}
        </div>
        <p className="muted">{t("roles.about")}</p>
        {adding && (
          <NewProfile
            onDone={(created) => {
              setAdding(false);
              if (created) load();
            }}
          />
        )}
        {data.profiles.length === 0 && (
          <p className="muted">{t("roles.none")}</p>
        )}
        {data.profiles.map((p) => (
          <RoleRow
            key={p.id}
            profile={p}
            hats={data.hats}
            run={(x) => void run(x)}
          />
        ))}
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
      </Card>
      <HatsCard
        hats={data.hats}
        onChange={load}
        canManage={canManageIdentities}
      />
      <ConnectedApps
        apps={data.apps}
        profiles={data.profiles}
        hats={data.hats}
        setRoles={(id, roles) => void run(api.setAppRoles(id, roles))}
        bindHat={
          canManageIdentities
            ? (id, hat) => void run(api.bindHat(id, hat))
            : undefined
        }
      />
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
