// The app: panel-frame-ui's dashboard shell (sidebar with the pages and Settings, a toolbar with
// sign out) in sky-brain's Constellation Night theme (theme.css), around the board (a project
// picker and the project's goals), a document's page, approvals, the agents page or Settings.
// Addresses come from router.ts; the words come from the catalog in the person's language (D78).
import {
  Alert,
  Button,
  EmptyState,
  LocaleProvider,
  PageHeader,
  Select,
  Skeleton,
  TextField,
  ThemeProvider,
} from "panel-frame-ui";
import { useCallback, useEffect, useState } from "react";
import { FormFooter, useFormSubmit } from "./FormFooter.tsx";
import { api, ApiError, type Me, type Project } from "./api.ts";
import { Agents } from "./Agents.tsx";
import { Schedules } from "./schedules/Schedules.tsx";
import { ApprovalLink, Approvals } from "./Approvals.tsx";
import { Notify } from "./Notify.tsx";
import { RenameProject } from "./RenameProject.tsx";
import { AppShell, type Page } from "./AppShell.tsx";
import { Board } from "./board/Board.tsx";
import { isKeepersProject } from "./board/keepers.ts";
import { DocPage } from "./docs/DocPage.tsx";
import { BrainView } from "./brain/BrainView.tsx";
import { LayerPage } from "./brain/LayerPage.tsx";
import { BookPage } from "./book/BookPage.tsx";
import { AboutPage } from "./brain/AboutPage.tsx";
import { LANGUAGE_PERSISTENCE, LANGUAGES, useT } from "./i18n/index.ts";
import { navigate, parseRoute, useRoute } from "./router.ts";
import { Settings } from "./Settings.tsx";

const PROJECT_KEY = "sky-brain.project";
// An approval link opened while signed out: where to go back to after sign-in.
const RETURN_KEY = "sky-brain.return";

/** Remembers an approval link opened while signed out, to return to after sign-in. */
function rememberReturn(): void {
  try {
    const route = parseRoute(location.pathname);
    if (route.page === "approval") sessionStorage.setItem(RETURN_KEY, route.id);
  } catch {
    // Storage refused: the person lands on Approvals instead.
  }
}

/** After sign-in lands on `/`, the approval link's request id that sent the person there. */
function takeReturn(): string | null {
  try {
    const id = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    const route = parseRoute(`/a/${id ?? ""}`);
    return route.page === "approval" ? route.id : null;
  } catch {
    return null;
  }
}
// The key public/theme-init.js and the sign-in and consent pages read too.
const THEME = { type: "localStorage", key: "sky-brain-theme" } as const;

function remembered(): string | null {
  try {
    return localStorage.getItem(PROJECT_KEY);
  } catch {
    return null;
  }
}

function remember(id: string): void {
  try {
    localStorage.setItem(PROJECT_KEY, id);
  } catch {
    // Private windows may refuse storage; the picker still works.
  }
}

export function App() {
  return (
    <LocaleProvider languages={LANGUAGES} persistence={LANGUAGE_PERSISTENCE}>
      <ThemeProvider persistence={THEME} systemMode="resolved">
        <Root />
      </ThemeProvider>
    </LocaleProvider>
  );
}

function Root() {
  const [me, setMe] = useState<Me | null | "signed-out">(null);
  const [error, setError] = useState<string | null>(null);
  const [brainOpen, setBrainOpen] = useState(false);
  const route = useRoute();
  const t = useT();
  const page: Page =
    route.page === "approval"
      ? "approvals"
      : route.page === "doc" || route.page === "layer"
        ? "board"
        : route.page;

  useEffect(() => {
    api.me().then(
      (m) => {
        const back = location.pathname === "/" ? takeReturn() : null;
        if (back) navigate({ page: "approval", id: back }, true);
        setMe(m);
      },
      (err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          // Signed out: the sign-in page (with the brain and how it works) is the way in.
          rememberReturn();
          setMe("signed-out");
          location.replace("/sign-in");
        } else setError(err instanceof Error ? err.message : String(err));
      },
    );
  }, []);

  const signedIn = me !== null && me !== "signed-out" ? me : undefined;
  return (
    <AppShell
      me={signedIn}
      page={page}
      title={
        route.page === "doc"
          ? t("shell.document")
          : route.page === "layer"
            ? t(`part.${route.layer}`)
            : undefined
      }
      onPage={(p) => navigate({ page: p })}
      onBrain={() => setBrainOpen(true)}
      layer={route.page === "layer" ? route.layer : undefined}
    >
      {brainOpen && signedIn && (
        <BrainView onClose={() => setBrainOpen(false)} />
      )}
      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : me === null ? (
        <Skeleton className="loading" />
      ) : me === "signed-out" ? (
        <EmptyState
          title="Sign in to see your board"
          description="Goals and tasks your agents propose wait here for your approval."
          action={
            <a className="pf-button pf-button-primary" href="/sign-in">
              Sign in
            </a>
          }
        />
      ) : route.page === "layer" ? (
        <LayerPage key={route.layer} layer={route.layer} />
      ) : route.page === "book" ? (
        <BookPage chapter={route.chapter} />
      ) : route.page === "about" ? (
        <AboutPage />
      ) : route.page === "settings" ? (
        <Settings />
      ) : route.page === "doc" ? (
        <DocPage key={route.entryId} entryId={route.entryId} me={me} />
      ) : route.page === "approval" ? (
        <>
          <PageHeader
            title="An agent is asking"
            description="This is exactly what will change. Only you can approve it."
          />
          <ApprovalLink id={route.id} />
        </>
      ) : page === "approvals" ? (
        <>
          <PageHeader
            title="Approvals"
            description="What your agents asked you to approve, in one place."
          />
          <Notify />
          <Approvals />
        </>
      ) : page === "schedules" ? (
        <>
          <PageHeader
            title="Keepers"
            description="The Keepers look after your brain: when each one runs, whether it asks you first, and its jobs."
          />
          <Schedules
            goal={route.page === "schedules" ? route.goal : undefined}
          />
        </>
      ) : page === "board" ? (
        <>
          <PageHeader
            title="Board"
            description="What your agents propose waits here. Only you approve. Review today's list, or see every goal."
          />
          <Projects
            me={me}
            goal={route.page === "board" ? route.goal : undefined}
          />
        </>
      ) : (
        <>
          <PageHeader
            title="Roles and connected apps"
            description="Name the roles your agents play, and pick the roles each app acts as."
          />
          <Agents />
        </>
      )}
    </AppShell>
  );
}

/** The board; `goal` (from /goals/<id>) picks that goal's project and opens the goal. */
function Projects({ me, goal }: { me: Me; goal?: string }) {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [selected, setSelected] = useState<string | null>(remembered());
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    // The Keepers project has its own page (D77): the Board lists only real work.
    api.projects().then(
      (ps) => setProjects(ps.filter((p) => !isKeepersProject(p))),
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    if (!goal) return;
    let live = true;
    Promise.all([api.goal(goal), api.projects()]).then(
      ([r, ps]) => {
        if (!live) return;
        // A Keeper's standing goal opens on the Keepers page (D77).
        const p = ps.find((x) => x.id === r.goal.project_id);
        if (p && isKeepersProject(p))
          navigate({ page: "schedules", goal }, true);
        else setSelected(r.goal.project_id);
      },
      () => undefined, // Gone or not yours: the board opens as usual.
    );
    return () => {
      live = false;
    };
  }, [goal]);

  if (projects === null) {
    return error ? (
      <Alert tone="error">{error}</Alert>
    ) : (
      <Skeleton className="loading" />
    );
  }
  const current =
    projects.find((p) => p.id === selected) ?? projects[0] ?? null;
  const writable = me.workspaces.filter((w) => w.role !== "viewer");

  return (
    <>
      <section className="toolbar">
        {projects.length > 0 && (
          <Select
            label="Project"
            value={current?.id ?? ""}
            onValueChange={(id) => {
              setSelected(id);
              remember(id);
            }}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
          />
        )}
        {current &&
          !renaming &&
          writable.some((w) => w.id === current.workspace_id) && (
            <Button
              variant="secondary"
              className="icon-button"
              aria-label="Rename project"
              title="Rename project"
              onClick={() => setRenaming(true)}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M13.5 3.5l3 3L7 16H4v-3z" />
                <path d="M11.5 5.5l3 3" />
              </svg>
            </Button>
          )}
        {writable.length > 0 && !adding && (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            New project
          </Button>
        )}
      </section>
      {adding && (
        <NewProject
          workspaces={writable}
          onDone={(p) => {
            setAdding(false);
            if (p) {
              setSelected(p.id);
              remember(p.id);
              load();
            }
          }}
        />
      )}
      {renaming && current && (
        <RenameProject
          project={current}
          onDone={(p) => {
            setRenaming(false);
            if (p) load();
          }}
        />
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {current ? (
        <Board key={current.id} project={current} openGoal={goal} />
      ) : (
        !adding && (
          <EmptyState
            title="No projects yet"
            description="Create a project to start a board."
          />
        )
      )}
    </>
  );
}

function NewProject(props: {
  workspaces: Me["workspaces"];
  onDone: (p: Project | null) => void;
}) {
  const [name, setName] = useState("");
  const [workspace, setWorkspace] = useState(props.workspaces[0]!.id);
  const { busy, error, submit } = useFormSubmit();
  return (
    <form
      className="pf-card form"
      onSubmit={(e) =>
        submit(e, () => api.createProject(workspace, name).then(props.onDone))
      }
    >
      <h2>New project</h2>
      {props.workspaces.length > 1 && (
        <Select
          label="Workspace"
          value={workspace}
          onValueChange={setWorkspace}
          options={props.workspaces.map((w) => ({
            value: w.id,
            label: w.name,
          }))}
        />
      )}
      <TextField
        label="Name"
        autoFocus
        required
        maxLength={120}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <FormFooter
        error={error}
        submitLabel="Create"
        disabled={busy || !name.trim()}
        onCancel={() => props.onDone(null)}
      />
    </form>
  );
}
