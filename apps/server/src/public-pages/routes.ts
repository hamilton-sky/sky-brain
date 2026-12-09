// The public pages (D81): /privacy and /docs, readable without signing in, for people and for
// the Claude connector directory. Same headers as the auth pages: `default-src 'self'`, so the
// stylesheet and the theme script are served as files (sendPage).
import type express from "express";
import { themeScript } from "../auth/pages/theme-script.ts";
import { sendPage as send } from "../auth/routes.ts";
import { docsHtml } from "./docs.ts";
import { privacyHtml } from "./privacy.ts";
import { style } from "./style.ts";
import type { PageContext } from "./layout.ts";

/** Mounts the public pages; `origin` is the public URL they name (PUBLIC_URL). */
export function mountPublicPages(app: express.Express, origin: string): void {
  const context: PageContext = { origin };
  const privacy = privacyHtml(context);
  const docs = docsHtml(context);
  app.get("/privacy", (_req, res) => send(res, privacy, "html"));
  app.get("/docs", (_req, res) => send(res, docs, "html"));
  app.get("/public-pages/site.css", (_req, res) =>
    send(res, style, "text/css"),
  );
  app.get("/public-pages/site.js", (_req, res) =>
    send(res, themeScript, "text/javascript"),
  );
}
