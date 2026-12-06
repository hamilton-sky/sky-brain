// The app: panel-frame-ui's dashboard shell (sidebar with the pages and Settings, a toolbar with
// sign out) in sky-brain's Constellation Night theme (theme.css) or a palette the person picked, around the board (a project
// picker and the project's goals), a document's page, approvals, the agents page or Settings.
// Addresses come from router.ts; the words come from the catalog in the person's language (D78).
import {
  Alert,
  Button,
  EmptyState,
  LocaleProvider,
  PageHeader,
  Skeleton,
  ThemeProvider,
} from "panel-frame-ui";
import { useEffect, useState } from "react";
import { api, ApiError, type Me } from "./api.ts";
import { Agents } from "./Agents.tsx";
import { Schedules } from "./schedules/Schedules.tsx";
import { ApprovalLink, Approvals } from "./Approvals.tsx";
import { Notify } from "./Notify.tsx";
import { Projects } from "./Projects.tsx";
import { AppShell, type Page } from "./AppShell.tsx";
import { DocPage } from "./docs/DocPage.tsx";
import { BrainView } from "./brain/BrainView.tsx";
import { LayerPage } from "./brain/LayerPage.tsx";
import { BookPage } from "./book/BookPage.tsx";
import { AboutPage } from "./brain/AboutPage.tsx";
import { LANGUAGE_PERSISTENCE, LANGUAGES, useT } from "./i18n/index.ts";
import { saveLanguage, useAccountLanguage } from "./i18n/accountLanguage.ts";
import { useErrorText } from "./i18n/errors.ts";
import { navigate, parseRoute, useRoute } from "./router.ts";
import { Palettes } from "./Palettes.tsx";
import { Settings } from "./Settings.tsx";
import { TeamPage } from "./TeamPage.tsx";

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

export function App() {
  return (
    <LocaleProvider
      languages={LANGUAGES}
      persistence={LANGUAGE_PERSISTENCE}
      onLanguageChange={saveLanguage}
    >
      <ThemeProvider persistence={THEME} systemMode="resolved">
        <Palettes>
          <Root />
        </Palettes>
      </ThemeProvider>
    </LocaleProvider>
  );
}

function Root() {
  const [me, setMe] = useState<Me | null | "signed-out">(null);
  const [error, setError] = useState<unknown>(null);
  const [brainOpen, setBrainOpen] = useState(false);
  const route = useRoute();
  const t = useT();
  const errorText = useErrorText();
  const page: Page =
    route.page === "approval"
      ? "approvals"
      : route.page === "doc" || route.page === "layer"
        ? "board"
        : route.page === "keepers-board"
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
        } else setError(err);
      },
    );
  }, []);

  const signedIn = me !== null && me !== "signed-out" ? me : undefined;
  useAccountLanguage(signedIn);
  return (
    <AppShell
      me={signedIn}
      page={page}
      title={
        route.page === "doc"
          ? t("shell.document")
          : route.page === "layer"
            ? t(`part.${route.layer}`)
            : route.page === "keepers-board"
              ? t("keepers.boardTitle")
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
        <Alert tone="error">{errorText(error)}</Alert>
      ) : me === null ? (
        <Skeleton className="loading" />
      ) : me === "signed-out" ? (
        <EmptyState
          title={t("app.signInTitle")}
          description={t("app.signInBody")}
          action={
            <a className="pf-button pf-button-primary" href="/sign-in">
              {t("app.signIn")}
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
      ) : route.page === "team" ? (
        <TeamPage me={me} />
      ) : route.page === "doc" ? (
        <DocPage key={route.entryId} entryId={route.entryId} me={me} />
      ) : route.page === "approval" ? (
        <>
          <PageHeader
            title={t("page.approval.title")}
            description={t("page.approval.description")}
          />
          <ApprovalLink id={route.id} />
        </>
      ) : page === "approvals" ? (
        <>
          <PageHeader
            title={t("nav.approvals")}
            description={t("page.approvals.description")}
          />
          <Notify />
          <Approvals />
        </>
      ) : page === "schedules" ? (
        <>
          <PageHeader
            title={t("nav.keepers")}
            description={t("page.keepers.description")}
          />
          <Button
            variant="secondary"
            onClick={() => navigate({ page: "keepers-board" })}
          >
            {t("keepers.viewBoard")}
          </Button>
          <Schedules
            goal={route.page === "schedules" ? route.goal : undefined}
          />
        </>
      ) : route.page === "keepers-board" ? (
        <>
          <PageHeader
            title={t("keepers.boardTitle")}
            description={t("keepers.boardDescription")}
          />
          <Projects me={me} keepersOnly />
        </>
      ) : page === "board" ? (
        <>
          <PageHeader
            title={t("nav.board")}
            description={t("page.board.description")}
          />
          <Projects
            me={me}
            goal={route.page === "board" ? route.goal : undefined}
          />
        </>
      ) : (
        <>
          <PageHeader
            title={t("page.agents.title")}
            description={t("page.agents.description")}
          />
          <Agents />
        </>
      )}
    </AppShell>
  );
}
