// Identities on the agents page (D30, D44, D64): the self-aspects of your brain (Parent,
// Engineer, Friend). Stored as hats. An agent works under one for a session, or always under the
// one its app is bound to; an identity only narrows what the agent sees.
import { Alert, Button, Card, TextField } from "panel-frame-ui";
import { useState } from "react";
import { FormFooter, useFormSubmit } from "./FormFooter.tsx";
import { QuickAdd } from "./QuickAdd.tsx";
import { api, type Hat } from "./api.ts";
import { useT } from "./i18n/index.ts";
import { useErrorText } from "./i18n/errors.ts";
import { toSlug } from "./identitySlug.ts";
import { matchesSearch } from "./SearchTabs.tsx";

/** Quick-add identities; their name and line are `identity.<slug>` in the catalog. */
const EXAMPLES = ["family", "work", "friends", "health"] as const;

export function HatsCard(props: {
  hats: Hat[];
  query: string;
  onChange: () => void;
  canManage: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const errorText = useErrorText();
  const run = (p: Promise<unknown>) =>
    p.then(props.onChange, (e: unknown) => setError(e));
  const unused = EXAMPLES.filter((x) => !props.hats.some((h) => h.slug === x));
  const shown = props.hats.filter((hat) =>
    matchesSearch(props.query, hat.name, hat.slug, hat.description),
  );
  return (
    <Card>
      {props.canManage && !adding && (
        <div className="section-head">
          <Button variant="secondary" onClick={() => setAdding(true)}>
            {t("identities.new")}
          </Button>
        </div>
      )}
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {props.canManage && adding && (
        <NewHat
          onDone={(created) => {
            setAdding(false);
            if (created) props.onChange();
          }}
        />
      )}
      {shown.length === 0 && (
        <p className="muted" role="status">
          {t(props.query.trim() ? "agents.noMatches" : "identities.none")}
        </p>
      )}
      {shown.map((h) => (
        <div className="item-row" key={h.id}>
          <span className="row">
            <strong dir="auto">{h.name}</strong>
            <span className="muted small">{h.description || h.slug}</span>
          </span>
          {props.canManage && (
            <Button
              variant="danger"
              className="small-button"
              onClick={() => void run(api.deleteHat(h.id))}
            >
              {t("roles.delete")}
            </Button>
          )}
        </div>
      ))}
      {props.canManage && !props.query.trim() && (
        <QuickAdd
          items={unused.map((x) => ({
            key: x,
            label: t(`identity.${x}`),
            hint: t(`identity.${x}.about`),
          }))}
          onAdd={(slug) => {
            const x = unused.find((h) => h === slug);
            if (x)
              void run(
                api.createHat(x, t(`identity.${x}`), t(`identity.${x}.about`)),
              );
          }}
        />
      )}
    </Card>
  );
}

function NewHat(props: { onDone: (created: boolean) => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const { busy, error, submit } = useFormSubmit();
  const [made] = useState(Date.now);
  const slug = toSlug(name, made);
  return (
    <form
      className="form"
      onSubmit={(e) =>
        submit(e, () =>
          api.createHat(slug, name, description).then(() => props.onDone(true)),
        )
      }
    >
      <TextField
        label={t("common.name")}
        autoFocus
        required
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        label={t("identities.aboutField")}
        maxLength={600}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <FormFooter
        error={error}
        submitLabel={t("common.create")}
        disabled={busy || !slug}
        onCancel={() => props.onDone(false)}
      />
    </form>
  );
}
