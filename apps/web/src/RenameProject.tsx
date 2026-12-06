// Editing a project (people who are owners or editors): its name and the identity it belongs to
// (D80). The slug stays, so links keep working. The name box and the identity picker are shared
// with the New project form.
import { Select, TextField } from "panel-frame-ui";
import { useState } from "react";
import { FormFooter, useFormSubmit } from "./FormFooter.tsx";
import { api, type Hat, type Project } from "./api.ts";
import { useT } from "./i18n/index.ts";

/** The project name box, shared by New project and Rename project. */
function ProjectNameField(props: {
  value: string;
  onChange: (name: string) => void;
}) {
  const t = useT();
  return (
    <TextField
      label={t("common.name")}
      autoFocus
      required
      maxLength={120}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

/** Which identity a project belongs to; "" is none. Hidden when the person has no identities. */
function IdentityField(props: {
  identities: Hat[];
  value: string;
  onChange: (id: string) => void;
  allowShared: boolean;
}) {
  const t = useT();
  if (props.identities.length === 0) return null;
  return (
    <Select
      label={t("project.identity")}
      value={props.value || "none"}
      onValueChange={(v) => props.onChange(v === "none" ? "" : v)}
      options={[
        ...(props.allowShared
          ? [{ value: "none", label: t("project.noIdentity") }]
          : []),
        ...props.identities.map((h) => ({ value: h.id, label: h.name })),
      ]}
    />
  );
}

/** A project's name and identity, shared by New project and Edit project. */
export function ProjectFields(props: {
  name: string;
  onName: (name: string) => void;
  identities: Hat[];
  identity: string;
  onIdentity: (id: string) => void;
  allowShared?: boolean;
}) {
  return (
    <>
      <ProjectNameField value={props.name} onChange={props.onName} />
      <IdentityField
        identities={props.identities}
        value={props.identity}
        onChange={props.onIdentity}
        allowShared={props.allowShared !== false}
      />
    </>
  );
}

export function RenameProject(props: {
  project: Project;
  identities: Hat[];
  onDone: (p: Project | null) => void;
  allowShared: boolean;
}) {
  const t = useT();
  const [name, setName] = useState(props.project.name);
  const [identity, setIdentity] = useState(props.project.identity_id ?? "");
  const { busy, error, submit } = useFormSubmit();
  const renamed = name.trim() !== props.project.name;
  const moved = identity !== (props.project.identity_id ?? "");
  const save = async (): Promise<Project> => {
    let project = props.project;
    if (renamed) project = await api.renameProject(project.id, name);
    if (moved)
      project = await api.setProjectIdentity(project.id, identity || null);
    return project;
  };
  return (
    <form
      className="pf-card form"
      onSubmit={(e) => submit(e, () => save().then(props.onDone))}
    >
      <h2>{t("project.rename")}</h2>
      <ProjectFields
        name={name}
        onName={setName}
        identities={props.identities}
        identity={identity}
        onIdentity={setIdentity}
        allowShared={props.allowShared}
      />
      <FormFooter
        error={error}
        submitLabel={t("common.save")}
        disabled={busy || !name.trim() || (!renamed && !moved)}
        onCancel={() => props.onDone(null)}
      />
    </form>
  );
}
