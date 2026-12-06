// The Board page's toolbar and board: an identity switch (D80), a project picker, and New and
// Edit project. Picking an identity shows only the projects that belong to it, so Parent's kids
// and Work's code never share a list; "All identities" shows every project.
import { Alert, Button, EmptyState, Select, Skeleton } from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import { FormFooter, useFormSubmit } from "./FormFooter.tsx";
import { api, type Hat, type Me, type Project } from "./api.ts";
import { ProjectFields, RenameProject } from "./RenameProject.tsx";
import { Board } from "./board/Board.tsx";
import { isKeepersProject } from "./board/keepers.ts";
import { useT } from "./i18n/index.ts";
import { useErrorText } from "./i18n/errors.ts";
import { navigate } from "./router.ts";

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse storage; the pickers still work.
  }
}

/** The board; `goal` (from /goals/<id>) picks that goal's project and opens the goal. */
export function Projects({
  me,
  goal,
  keepersOnly = false,
  onOpened,
}: {
  me: Me;
  goal?: string;
  keepersOnly?: boolean;
  onOpened?: () => void;
}) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [identities, setIdentities] = useState<Hat[]>([]);
  const scope = `${me.user_id}.${me.workspaces[0]?.id}`;
  const projectKey = `sky-brain.project.${scope}`;
  const identityKey = `sky-brain.identity.${scope}`;
  // "" is every identity.
  const [identity, setIdentity] = useState(
    () => stored(identityKey) ?? stored("sky-brain.identity") ?? "",
  );
  const [selected, setSelected] = useState(
    () => stored(projectKey) ?? stored("sky-brain.project"),
  );
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const errorText = useErrorText();

  const load = useCallback(() => {
    // The Keepers project has its own page (D77): the Board lists only real work.
    api.projects().then(
      (ps) =>
        setProjects(ps.filter((p) => isKeepersProject(p) === keepersOnly)),
      (e: unknown) => setError(e),
    );
  }, [keepersOnly]);
  useEffect(load, [load]);
  useEffect(() => {
    api.hats().then(setIdentities, () => undefined);
  }, []);
  useEffect(() => {
    if (!goal) return;
    let live = true;
    Promise.all([api.goal(goal), api.projects()]).then(
      ([r, ps]) => {
        if (!live) return;
        const p = ps.find((x) => x.id === r.goal.project_id);
        // A Keeper's standing goal opens on the Keepers page (D77).
        if (p && isKeepersProject(p)) {
          navigate({ page: "schedules", goal }, true);
          return;
        }
        setSelected(r.goal.project_id);
        onOpened?.();
        // The goal's project must be in the list: switch to its identity, or to all.
        setIdentity((cur) => (cur && p?.identity_id !== cur ? "" : cur));
      },
      () => undefined, // Gone or not yours: the board opens as usual.
    );
    return () => {
      live = false;
    };
  }, [goal, onOpened]);

  if (projects === null) {
    return error ? (
      <Alert tone="error">{errorText(error)}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  // An identity that was deleted since it was remembered shows everything.
  const known = identities.some((h) => h.id === identity) ? identity : "";
  const shown = keepersOnly
    ? projects
    : known
      ? projects.filter((p) => p.identity_id === known)
      : projects;
  const current = keepersOnly
    ? (shown[0] ?? null)
    : (shown.find((p) => p.id === selected) ?? shown[0] ?? null);
  const writable = me.workspaces.filter(
    (w) => w.role !== "viewer" && w.identity_ids === null,
  );
  const canEditCurrent = me.workspaces.some(
    (w) => w.id === current?.workspace_id && w.role !== "viewer",
  );
  const pick = (id: string) => {
    setSelected(id);
    store(projectKey, id);
  };

  return (
    <>
      <section className="toolbar">
        {keepersOnly ? (
          <Button
            variant="secondary"
            onClick={() => navigate({ page: "board" })}
          >
            {t("project.allProjects")}
          </Button>
        ) : (
          me.workspaces[0]?.identity_ids === null && (
            <Button
              variant="secondary"
              onClick={() => navigate({ page: "keepers-board" })}
            >
              {t("project.keepersBoard")}
            </Button>
          )
        )}
        {!keepersOnly && identities.length > 0 && (
          <Select
            label={t("project.identity")}
            value={known || "all"}
            onValueChange={(v) => {
              const next = v === "all" ? "" : v;
              setIdentity(next);
              store(identityKey, next);
            }}
            options={[
              { value: "all", label: t("project.allIdentities") },
              ...identities.map((h) => ({ value: h.id, label: h.name })),
            ]}
          />
        )}
        {shown.length > 0 && (
          <Select
            label={t("project.label")}
            value={current?.id ?? ""}
            onValueChange={pick}
            options={shown.map((p) => ({ value: p.id, label: p.name }))}
          />
        )}
        {!keepersOnly && current && canEditCurrent && !renaming && (
          <Button
            variant="secondary"
            className="icon-button"
            aria-label={t("project.rename")}
            title={t("project.rename")}
            onClick={() => setRenaming(true)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M13.5 3.5l3 3L7 16H4v-3z" />
              <path d="M11.5 5.5l3 3" />
            </svg>
          </Button>
        )}
        {!keepersOnly && writable.length > 0 && !adding && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            {t("project.new")}
          </Button>
        )}
      </section>
      {adding && (
        <NewProject
          workspaces={writable}
          identities={identities}
          identity={known}
          onDone={(p) => {
            setAdding(false);
            if (p) {
              pick(p.id);
              load();
            }
          }}
        />
      )}
      {renaming && current && (
        <RenameProject
          project={current}
          identities={identities}
          allowShared={me.workspaces[0]?.identity_ids === null}
          onDone={(p) => {
            setRenaming(false);
            if (p) load();
          }}
        />
      )}
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {current ? (
        <Board
          key={current.id}
          project={current}
          openGoal={goal}
          canWrite={canEditCurrent}
        />
      ) : (
        !adding && (
          <EmptyState
            title={known ? t("project.noneForIdentity") : t("project.none")}
            description={t("project.noneHint")}
          />
        )
      )}
    </>
  );
}

function NewProject(props: {
  workspaces: Me["workspaces"];
  identities: Hat[];
  /** The identity picked on the Board, preselected. */
  identity: string;
  onDone: (p: Project | null) => void;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [workspace, setWorkspace] = useState(props.workspaces[0]!.id);
  const [identity, setIdentity] = useState(props.identity);
  const { busy, error, submit } = useFormSubmit();
  return (
    <form
      className="pf-card form"
      onSubmit={(e) =>
        submit(e, () =>
          api
            .createProject(workspace, name, identity || null)
            .then(props.onDone),
        )
      }
    >
      <h2>{t("project.new")}</h2>
      {props.workspaces.length > 1 && (
        <Select
          label={t("project.workspace")}
          value={workspace}
          onValueChange={setWorkspace}
          options={props.workspaces.map((w) => ({
            value: w.id,
            label: w.name,
          }))}
        />
      )}
      <ProjectFields
        name={name}
        onName={setName}
        identities={props.identities}
        identity={identity}
        onIdentity={setIdentity}
      />
      <FormFooter
        error={error}
        submitLabel={t("common.create")}
        disabled={busy || !name.trim()}
        onCancel={() => props.onDone(null)}
      />
    </form>
  );
}
