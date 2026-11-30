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

export function Agents() {
  const [data, setData] = useState<{
    profiles: AgentProfile[];
    apps: ConnectedApp[];
    hats: Hat[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    Promise.all([api.agents(), api.hats()]).then(
      ([agents, hats]) => setData({ ...agents, hats }),
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(load, [load]);

  const run = (p: Promise<unknown>) =>
    p.then(load, (e: Error) => setError(e.message));

  if (!data) {
    return error ? (
      <Alert tone="error">{error}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  const unused = AGENT_TEMPLATES.filter(
    (t) => !data.profiles.some((p) => p.slug === t.slug),
  );

  return (
    <>
      {error && <Alert tone="error">{error}</Alert>}
      <Card>
        <div className="section-head">
          <h2>Roles</h2>
          {!adding && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              New role
            </Button>
          )}
        </div>
        <p className="muted">
          A role names what an agent does for you. Keepers look after the brain
          under every identity; Workers belong to an identity. Agents still only
          propose; you approve.
        </p>
        {adding && (
          <NewProfile
            onDone={(created) => {
              setAdding(false);
              if (created) load();
            }}
          />
        )}
        {data.profiles.length === 0 && (
          <p className="muted">No roles yet. Every app acts as a Guest.</p>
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
          items={unused.map((t) => ({
            key: t.slug,
            label: t.name,
            hint: t.job,
          }))}
          onAdd={(slug) => {
            const t = unused.find((x) => x.slug === slug);
            if (t)
              void run(
                api.createAgentProfile(t.slug, t.name, t.kind, {
                  template: t.slug,
                }),
              );
          }}
        />
      </Card>
      <HatsCard hats={data.hats} onChange={load} />
      <ConnectedApps
        apps={data.apps}
        profiles={data.profiles}
        hats={data.hats}
        setRoles={(id, roles) => void run(api.setAppRoles(id, roles))}
        bindHat={(id, hat) => void run(api.bindHat(id, hat))}
      />
    </>
  );
}

function NewProfile(props: { onDone: (created: boolean) => void }) {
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
        label="Name"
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
        label="Short id"
        required
        maxLength={24}
        pattern="[a-z][a-z0-9-]*"
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
      />
      <Select
        label="Kind"
        value={kind}
        onValueChange={(v) => setKind(v as AgentProfile["kind"])}
        options={[
          { value: "worker", label: "Worker", description: "Does your work" },
          {
            value: "steward",
            label: "Keeper",
            description: "Looks after the brain, under every identity",
          },
        ]}
      />
      <FormFooter
        error={error}
        submitLabel="Create"
        disabled={busy || !name.trim() || !slug}
        onCancel={() => props.onDone(false)}
      />
    </form>
  );
}
