// The app's few addresses: `/` (the board), `/goals/<goal id>` (the board with that goal open), `/approvals`, `/a/<request id>` (an approval link an
// agent hands the person), `/briefing` (health and the daily briefing, D82, D85), `/agents`, `/about` (about your brain, D62), `/settings` (language and theme, D78), `/schedules` or `/keepers` (the Keepers, D65; `/keepers/<goal id>` opens a Keeper's jobs, D77), `/docs/<entry id>` (a document's own page), and
// `/brain/<layer>` (one layer of the brain: about-me, notebooks or inbox), and `/book` or
// `/book/<chapter>` (the brain book, D46). The server and Vercel answer every other path with index.html, so a link or a reload
// lands back here.
import { useEffect, useState } from "react";

export type Route =
  | { page: "board"; goal?: string }
  | { page: "approvals" }
  | { page: "briefing" }
  | { page: "agents" }
  | { page: "team" }
  | { page: "about" }
  | { page: "settings" }
  | { page: "schedules"; goal?: string }
  | { page: "keepers-board" }
  | { page: "book"; chapter?: string }
  | { page: "approval"; id: string }
  | { page: "doc"; entryId: string }
  | { page: "layer"; layer: EntryLayer };

/** The layers that hold entries, as the brain view and the layer pages name them. */
export type EntryLayer = "core" | "long" | "short";
const LAYER_SLUGS: Record<EntryLayer, string> = {
  core: "about-me",
  long: "notebooks",
  short: "inbox",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseRoute(path: string): Route {
  if (path === "/team") return { page: "team" };
  if (path === "/briefing") return { page: "briefing" };
  if (path === "/agents") return { page: "agents" };
  if (path === "/about") return { page: "about" };
  if (path === "/settings") return { page: "settings" };
  if (path === "/schedules" || path === "/keepers")
    return { page: "schedules" };
  if (path === "/keepers/board" || path === "/keepers/board/")
    return { page: "keepers-board" };
  const keeper = /^\/keepers\/([^/]+)\/?$/.exec(path)?.[1];
  if (keeper && UUID.test(keeper)) return { page: "schedules", goal: keeper };
  if (path === "/approvals") return { page: "approvals" };
  const book = /^\/book(?:\/([a-z-]+))?\/?$/.exec(path);
  if (book)
    return book[1] ? { page: "book", chapter: book[1] } : { page: "book" };
  const layer = /^\/brain\/([a-z-]+)\/?$/.exec(path)?.[1];
  const found = (Object.keys(LAYER_SLUGS) as EntryLayer[]).find(
    (l) => LAYER_SLUGS[l] === layer,
  );
  if (found) return { page: "layer", layer: found };
  const goal = /^\/goals\/([^/]+)\/?$/.exec(path)?.[1];
  if (goal && UUID.test(goal)) return { page: "board", goal };
  const m = /^\/(docs|a)\/([^/]+)\/?$/.exec(path);
  if (m && UUID.test(m[2]!)) {
    return m[1] === "a"
      ? { page: "approval", id: m[2]! }
      : { page: "doc", entryId: m[2]! };
  }
  return { page: "board" };
}

export function routePath(route: Route): string {
  switch (route.page) {
    case "doc":
      return `/docs/${route.entryId}`;
    case "approval":
      return `/a/${route.id}`;
    case "layer":
      return `/brain/${LAYER_SLUGS[route.layer]}`;
    case "board":
      return route.goal ? `/goals/${route.goal}` : "/";
    case "schedules":
      return route.goal ? `/keepers/${route.goal}` : "/schedules";
    case "keepers-board":
      return "/keepers/board";
    case "book":
      return route.chapter ? `/book/${route.chapter}` : "/book";
    default:
      return `/${route.page}`;
  }
}

/** The canonical address of a resource that may belong to another brain. */
export function resourceLink(route: Route): string | null {
  switch (route.page) {
    case "approval":
    case "doc":
      return routePath(route);
    case "board":
    case "schedules":
      return route.goal ? routePath(route) : null;
    default:
      return null;
  }
}

export function resetRouteOnBrainSwitch(
  route: Route,
  openedLink: boolean,
): boolean {
  return openedLink || resourceLink(route) === null;
}

const EVENT = "sky-brain:navigate";

/** Goes to a route; `replace` swaps the current history entry (no extra Back step). */
export function navigate(route: Route, replace = false): void {
  const path = routePath(route);
  if (replace) history.replaceState(null, "", path);
  else if (location.pathname !== path) history.pushState(null, "", path);
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo(0, 0);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.pathname));
  useEffect(() => {
    const update = () => setRoute(parseRoute(location.pathname));
    window.addEventListener("popstate", update);
    window.addEventListener(EVENT, update);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener(EVENT, update);
    };
  }, []);
  return route;
}
