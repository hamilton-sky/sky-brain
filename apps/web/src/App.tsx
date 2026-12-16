// The app: panel-frame-ui's dashboard shell (sidebar with the pages and Settings, a toolbar with
// sign out) in sky-brain's Constellation Night theme (theme.css) or a palette the person picked, around the board (a project
// picker and the project's goals), a document's page, approvals, the agents page or Settings.
// Addresses come from router.ts; the words come from the catalog in the person's language (D78).
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  LocaleProvider,
  PageHeader,
  Skeleton,
  ThemeProvider,
} from "panel-frame-ui";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiError,
  setApiWorkspace,
  type BrainWorkspace,
  type Me,
  type ReceivedWorkspaceInvite,
} from "./api.ts";
import { BrainChooser, type InviteList } from "./BrainChooser.tsx";
import {
  initialBrain,
  personalBrain,
  rememberBrain,
  savedBrain,
} from "./brainSelection.ts";
import "./brain-chooser.css";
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
import { Briefing } from "./briefing/Briefing.tsx";
import { HealthCard } from "./briefing/HealthCard.tsx";
import { AboutPage } from "./brain/AboutPage.tsx";
import { LANGUAGE_PERSISTENCE, LANGUAGES, useT } from "./i18n/index.ts";
import { saveLanguage, useAccountLanguage } from "./i18n/accountLanguage.ts";
import { useErrorText } from "./i18n/errors.ts";
import {
  navigate,
  parseRoute,
  resetRouteOnBrainSwitch,
  resourceLink,
  useRoute,
  type Route,
} from "./router.ts";
import { Palettes } from "./Palettes.tsx";
import { Settings } from "./Settings.tsx";
import { TeamPage } from "./TeamPage.tsx";

const RETURN_KEY = "sky-brain.return";

/** Remembers a resource link opened while signed out, to return to after sign-in. */
function rememberReturn(): void {
  try {
    const path = resourceLink(parseRoute(location.pathname));
    if (path) sessionStorage.setItem(RETURN_KEY, path);
  } catch {
    // Storage refused: the person lands on the Board instead.
  }
}

function takeReturn(): Route | null {
  try {
    const saved = sessionStorage.getItem(RETURN_KEY) ?? "";
    sessionStorage.removeItem(RETURN_KEY);
    // Earlier clients stored only approval ids.
    const route = parseRoute(saved.startsWith("/") ? saved : `/a/${saved}`);
    return resourceLink(route) ? route : null;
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
  const [active, setActive] = useState<BrainWorkspace>();
  const [chooserOpen, setChooserOpen] = useState(false);
  const [invites, setInvites] = useState<InviteList>({ state: "loading" });
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState(false);
  const route = useRoute();
  const link = resourceLink(route);
  const linkScope = link && active ? `${active.id}${link}` : null;
  const openedLink = useRef<string | null>(null);
  const markLinkOpened = useCallback(() => {
    openedLink.current = linkScope;
  }, [linkScope]);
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
    let live = true;
    const received = api.receivedInvites().then<InviteList, InviteList>(
      (invites) => ({ state: "ready", invites }),
      () => ({ state: "error" }),
    );
    Promise.all([api.me(), received]).then(
      ([account, list]) => {
        if (!live) return;
        const back = location.pathname === "/" ? takeReturn() : null;
        if (back) navigate(back, true);
        const selected = initialBrain(
          account,
          savedBrain(account.user_id),
          list.state !== "ready" || list.invites.length > 0,
        );
        if (selected) {
          setApiWorkspace(selected.id);
          rememberBrain(account.user_id, selected.id);
          setActive(selected);
        }
        setMe(account);
        setInvites(list);
      },
      (err: unknown) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 401) {
          rememberReturn();
          setMe("signed-out");
          location.replace("/sign-in");
        } else setError(err);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const account = me !== null && me !== "signed-out" ? me : undefined;
  const signedIn =
    account && active ? { ...account, workspaces: [active] } : undefined;
  useAccountLanguage(account);

  function refreshInvites() {
    setInvites({ state: "loading" });
    void api.receivedInvites().then(
      (items) => setInvites({ state: "ready", invites: items }),
      () => setInvites({ state: "error" }),
    );
  }

  function openBrain(
    account: Me,
    workspace: BrainWorkspace,
    fromInvite = false,
  ) {
    setApiWorkspace(workspace.id);
    rememberBrain(account.user_id, workspace.id);
    if (
      (active || fromInvite) &&
      resetRouteOnBrainSwitch(
        route,
        linkScope !== null && openedLink.current === linkScope,
      )
    ) {
      navigate({ page: "board" }, true);
    }
    openedLink.current = null;
    setActive(workspace);
    setBrainOpen(false);
    setChooserOpen(false);
    setAcceptError(false);
  }

  async function acceptInvite(invite: ReceivedWorkspaceInvite) {
    setAccepting(true);
    setAcceptError(false);
    try {
      const { workspace_id } = await api.acceptInvite(invite.id);
      const updated = await api.me();
      const workspace = updated.workspaces.find(
        (brain) => brain.id === workspace_id,
      );
      if (!workspace) {
        setAcceptError(true);
        return;
      }
      setMe(updated);
      setInvites((current) =>
        current.state === "ready"
          ? {
              state: "ready",
              invites: current.invites.filter((item) => item.id !== invite.id),
            }
          : current,
      );
      openBrain(updated, workspace, true);
    } catch {
      setAcceptError(true);
    } finally {
      setAccepting(false);
    }
  }

  const chooser = account && (
    <BrainChooser
      workspaces={account.workspaces}
      personal={personalBrain(account)}
      active={active}
      invites={invites}
      accepting={accepting}
      acceptError={acceptError}
      onPick={(brain) => openBrain(account, brain)}
      onAccept={(invite) => void acceptInvite(invite)}
      onRetryInvites={refreshInvites}
    />
  );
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
      activeBrain={active?.name}
      hasInvites={invites.state === "ready" && invites.invites.length > 0}
      onChooseBrain={() => {
        setAcceptError(false);
        setChooserOpen(true);
        refreshInvites();
      }}
      layer={route.page === "layer" ? route.layer : undefined}
    >
      {chooserOpen && (
        <Dialog
          open
          title={t("chooseBrain.title")}
          onOpenChange={(open) => {
            if (!open && !accepting) setChooserOpen(false);
          }}
          showCloseButton
          closeButtonLabel={t("common.close")}
        >
          {chooser}
        </Dialog>
      )}
      <Fragment key={active?.id}>
        {brainOpen && active && (
          <BrainView name={active.name} onClose={() => setBrainOpen(false)} />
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
        ) : !signedIn ? (
          <section className="brain-chooser-page">
            <PageHeader
              title={t("chooseBrain.title")}
              description={t("chooseBrain.description")}
            />
            {chooser}
          </section>
        ) : route.page === "layer" ? (
          <LayerPage key={route.layer} layer={route.layer} />
        ) : route.page === "book" ? (
          <BookPage chapter={route.chapter} />
        ) : route.page === "about" ? (
          <AboutPage />
        ) : route.page === "settings" ? (
          <Settings />
        ) : route.page === "team" ? (
          <TeamPage me={signedIn} />
        ) : route.page === "doc" ? (
          <DocPage
            key={route.entryId}
            entryId={route.entryId}
            me={signedIn}
            onOpened={markLinkOpened}
          />
        ) : route.page === "approval" ? (
          <>
            <PageHeader
              title={t("page.approval.title")}
              description={t("page.approval.description")}
            />
            <ApprovalLink
              key={route.id}
              id={route.id}
              onOpened={markLinkOpened}
              canWrite={active?.role !== "viewer"}
            />
          </>
        ) : route.page === "briefing" ? (
          <>
            <PageHeader
              title={t("nav.briefing")}
              description={t("page.briefing.description")}
            />
            <Briefing />
          </>
        ) : page === "approvals" ? (
          <>
            <PageHeader
              title={t("nav.approvals")}
              description={t("page.approvals.description")}
            />
            <Notify />
            <Approvals canWrite={active?.role !== "viewer"} />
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
              onOpened={markLinkOpened}
              canWrite={active?.role !== "viewer"}
            />
          </>
        ) : route.page === "keepers-board" ? (
          <>
            <PageHeader
              title={t("keepers.boardTitle")}
              description={t("keepers.boardDescription")}
            />
            <Projects me={signedIn} keepersOnly />
          </>
        ) : page === "board" ? (
          <>
            <PageHeader
              title={t("nav.board")}
              description={t("page.board.description")}
            />
            {route.page === "board" && !route.goal && <HealthCard />}
            <Projects
              me={signedIn}
              goal={route.page === "board" ? route.goal : undefined}
              onOpened={markLinkOpened}
            />
          </>
        ) : (
          <>
            <PageHeader title={t("nav.agents")} />
            <Agents canManageIdentities={active?.role === "owner"} />
          </>
        )}
      </Fragment>
    </AppShell>
  );
}
