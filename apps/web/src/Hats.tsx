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

/** Quick-add identities; their name and line are `identity.<slug>` in the catalog. */
const EXAMPLES = ["family", "work", "friends", "health"] as const;

/**
 * The identity's id from its name. A name with no Latin letters (Hebrew, Arabic, Russian) gets
 * a made-up id, since ids are lowercase Latin (hats_slug_format).
 */
export function toSlug(name: string, made = Date.now()): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || (name.trim() ? `identity-${made.toString(36)}` : "");
}

export function HatsCard(props: { hats: Hat[]; onChange: () => void }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const errorText = useErrorText();
  const run = (p: Promise<unknown>) =>
    p.then(props.onChange, (e: unknown) => setError(e));
  const unused = EXAMPLES.filter((x) => !props.hats.some((h) => h.slug === x));
  return (
    <Card>
      <div className="section-head">
        <h2>{t("identities.title")}</h2>
        {!adding && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            {t("identities.new")}
          </Button>
        )}
      </div>
      <p className="muted">{t("identities.about")}</p>
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {adding && (
        <NewHat
          onDone={(created) => {
            setAdding(false);
            if (created) props.onChange();
          }}
        />
      )}
      {props.hats.length === 0 && (
        <p className="muted">{t("identities.none")}</p>
      )}
      {props.hats.map((h) => (
        <div className="item-row" key={h.id}>
          <span className="row">
            <strong>{h.name}</strong>
            <span className="muted small">{h.description || h.slug}</span>
          </span>
          <Button
            variant="danger"
            className="small-button"
            onClick={() => void run(api.deleteHat(h.id))}
          >
            {t("roles.delete")}
          </Button>
        </div>
      ))}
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
