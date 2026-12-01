// A person adds a goal by hand; it starts as a draft like any agent's proposal.
import { TextField } from "panel-frame-ui";
import { useState } from "react";
import { api } from "../api.ts";
import { FormFooter, useFormSubmit } from "../FormFooter.tsx";
import { useT } from "../i18n/index.ts";

export function NewGoal(props: {
  projectId: string;
  onDone: (created: boolean) => void;
}) {
  const t = useT();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const { busy, error, submit } = useFormSubmit();
  return (
    <form
      className="pf-card form"
      onSubmit={(e) =>
        submit(e, () =>
          api
            .createGoal(props.projectId, title, body)
            .then(() => props.onDone(true)),
        )
      }
    >
      <TextField
        label={t("newGoal.title")}
        autoFocus
        required
        maxLength={200}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="pf-field">
        <span className="pf-field-label">{t("newGoal.done")}</span>
        <textarea
          className="pf-input"
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      <p className="muted small">{t("newGoal.note")}</p>
      <FormFooter
        error={error}
        submitLabel={t("newGoal.create")}
        disabled={busy || !title.trim()}
        onCancel={() => props.onDone(false)}
      />
    </form>
  );
}
