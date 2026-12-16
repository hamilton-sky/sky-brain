// The frame around every signed-in page: panel-frame-ui's dashboard shell with the sky-brain
// brand, the pages in the sidebar (with icons, so a collapsed sidebar still works), Settings at
// its foot (language and theme, D78), and a top bar with the page's name, who is signed in, and
// Sign out.
import { Button, DashboardShell } from "panel-frame-ui";
import type { ReactNode } from "react";
import { api, type Me } from "./api.ts";
import { useT, type Key } from "./i18n/index.ts";
import type { Part } from "./brain/brainData.ts";
import {
  BrainMark,
  BrandBanner,
  LayerLinks,
  useLayersOpen,
} from "./brain/SidebarBrain.tsx";
import { RailTips, RailToggle, useRail } from "./SidebarRail.tsx";
import "./rail.css";

export type Page =
  | "board"
  | "briefing"
  | "approvals"
  | "agents"
  | "schedules"
  | "book"
  | "about"
  | "settings"
  | "team";

declare global {
  interface Window {
    /** Set by /auth-pages/brain.js, the sign-in page's 3D brain. */
    skyBrainInit?: (canvas: HTMLCanvasElement) => void;
  }
}

const BOARD_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <rect x="2.5" y="3" width="4.5" height="14" rx="1.5" />
    <rect x="8.75" y="3" width="4.5" height="9" rx="1.5" />
    <rect x="15" y="3" width="2.5" height="11.5" rx="1.2" />
  </svg>
);
const BRIEFING_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <path d="M2.5 10h3l2-4.5 3 9 2-4.5h5" />
  </svg>
);
const AGENTS_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <rect x="4" y="6" width="12" height="9.5" rx="3" />
    <path d="M10 6V3.2M7.6 10.2h.01M12.4 10.2h.01M2 10v2.5M18 10v2.5" />
  </svg>
);
const APPROVALS_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <circle cx="10" cy="10" r="7" />
    <path d="M6.8 10.2 9 12.4l4.2-4.6" />
  </svg>
);
const SCHEDULES_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 6v4.2l2.8 1.8" />
  </svg>
);
const BOOK_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <path d="M10 5.5C8.5 4.2 6.3 3.6 3.5 3.8v11.4c2.8-.2 5 .4 6.5 1.7 1.5-1.3 3.7-1.9 6.5-1.7V3.8c-2.8-.2-5 .4-6.5 1.7Z" />
    <path d="M10 5.5v11.4" />
  </svg>
);
const ABOUT_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 9v4.5M10 6.5h.01" />
  </svg>
);
const SETTINGS_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <circle cx="10" cy="10" r="2.6" />
    <path d="M10 2.5v2.2M10 15.3v2.2M17.5 10h-2.2M4.7 10H2.5M15.3 4.7l-1.6 1.6M6.3 13.7l-1.6 1.6M15.3 15.3l-1.6-1.6M6.3 6.3 4.7 4.7" />
  </svg>
);
const TEAM_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" data-icon>
    <circle cx="7" cy="7" r="2.5" />
    <path d="M2.5 16c.3-2.5 1.8-4 4.5-4s4.2 1.5 4.5 4M14 6v6M11 9h6" />
  </svg>
);
const SIGN_OUT_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="btn-icon">
    <path d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8M12 6.5 15.5 10 12 13.5M15.5 10H8" />
  </svg>
);

type PageLink = { id: Page; label: Key; icon: ReactNode };

const PAGES: PageLink[] = [
  { id: "board", label: "nav.board", icon: BOARD_ICON },
  { id: "briefing", label: "nav.briefing", icon: BRIEFING_ICON },
  { id: "approvals", label: "nav.approvals", icon: APPROVALS_ICON },
  { id: "agents", label: "nav.agents", icon: AGENTS_ICON },
  { id: "schedules", label: "nav.keepers", icon: SCHEDULES_ICON },
  { id: "book", label: "nav.book", icon: BOOK_ICON },
  { id: "team", label: "nav.team", icon: TEAM_ICON },
  { id: "about", label: "nav.about", icon: ABOUT_ICON },
];
const SETTINGS: PageLink = {
  id: "settings",
  label: "nav.settings",
  icon: SETTINGS_ICON,
};

/** One page in the side panel: its icon, and its name (the tooltip when folded to the rail). */
function PageButton(props: {
  link: PageLink;
  current: boolean;
  className?: string;
  onPage: (page: Page) => void;
}) {
  const t = useT();
  const label = t(props.link.label);
  return (
    <button
      type="button"
      className={`pf-sidebar-link ${props.className ?? ""}`.trim()}
      data-tip={label}
      aria-label={label}
      aria-current={props.current ? "page" : undefined}
      onClick={() => props.onPage(props.link.id)}
    >
      {props.link.icon}
      <span className="nav-label">{label}</span>
    </button>
  );
}

/** Signs out, then shows the sign-in page with the brain, never the app's own frame. */
function signOut(): void {
  void api.signOut().finally(() => location.assign("/sign-in"));
}

export function AppShell(props: {
  me?: Me;
  page: Page;
  /** The top bar's name when it is not the page's (a document under Board). */
  title?: string;
  onPage: (page: Page) => void;
  /** Opens the brain view (D40); the header's brain is the way in once signed in. */
  onBrain?: () => void;
  activeBrain?: string;
  hasInvites?: boolean;
  onChooseBrain?: () => void;
  /** The brain layer whose page is shown, if any, so the sidebar marks it (D41). */
  layer?: Part;
  children: ReactNode;
}) {
  const t = useT();
  const [layersOpen, toggleLayers] = useLayersOpen();
  const [rail, toggleRail] = useRail();
  const brain = Boolean(props.me && props.onBrain);
  // With the layer list open, the Board is listed there, as the brain's working layer.
  const pages = (
    brain && layersOpen ? PAGES.filter((p) => p.id !== "board") : PAGES
  ).filter(
    (p) =>
      (p.id !== "team" || props.me?.workspaces[0]?.role === "owner") &&
      (p.id !== "schedules" || props.me?.workspaces[0]?.identity_ids === null),
  );
  const link = [...PAGES, SETTINGS].find((p) => p.id === props.page);
  const title = props.title ?? (link ? t(link.label) : "");
  return (
    <DashboardShell
      brand={
        <BrandBanner
          onBrain={brain ? props.onBrain : undefined}
          open={layersOpen}
          onToggle={toggleLayers}
        />
      }
      navigation={
        props.me && (
          <>
            {brain && layersOpen && (
              <LayerLinks
                current={
                  props.layer ?? (props.page === "board" ? "work" : null)
                }
              />
            )}
            {pages.map((p) => (
              <PageButton
                key={p.id}
                link={p}
                current={props.page === p.id && !props.layer}
                onPage={props.onPage}
              />
            ))}
          </>
        )
      }
      sidebarFooter={
        props.me && (
          <PageButton
            link={SETTINGS}
            className="nav-settings"
            current={props.page === "settings"}
            onPage={props.onPage}
          />
        )
      }
      toolbar={
        <>
          {props.me && <RailToggle rail={rail} onToggle={toggleRail} />}
          {props.me && <RailTips rail={rail} />}
          {props.me && props.onBrain && (
            <button
              type="button"
              className="brain-open-top"
              aria-label={t("shell.openBrain")}
              onClick={props.onBrain}
            >
              <BrainMark />
            </button>
          )}
          {props.activeBrain !== undefined && (
            <Button
              variant="secondary"
              className="active-brain"
              aria-label={t(
                props.hasInvites
                  ? "chooseBrain.activeWithInvites"
                  : "chooseBrain.active",
                { name: props.activeBrain },
              )}
              aria-haspopup="dialog"
              title={props.activeBrain}
              onClick={props.onChooseBrain}
            >
              <span className="active-brain-name">{props.activeBrain}</span>
              {props.hasInvites && (
                <span className="brain-invite-dot" aria-hidden="true" />
              )}
              <span aria-hidden="true">⌄</span>
            </Button>
          )}
          <span className="pf-toolbar-title">{props.me ? title : ""}</span>
          {props.me && (
            <>
              <span className="account" title={props.me.email}>
                <span className="avatar" aria-hidden="true">
                  {props.me.email.slice(0, 1).toUpperCase()}
                </span>
                <span className="account-email">{props.me.email}</span>
              </span>
              <Button
                variant="secondary"
                className="sign-out"
                onClick={signOut}
              >
                {SIGN_OUT_ICON}
                <span>{t("shell.signOut")}</span>
              </Button>
            </>
          )}
        </>
      }
    >
      {props.children}
    </DashboardShell>
  );
}
