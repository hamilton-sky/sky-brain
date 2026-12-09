// The frame every public page shares: head, the wordmark nav and a footer with the other
// public pages. Served under `default-src 'self'` (routes.ts), so it has no inline script or
// style; text is fixed English markup written here, never request data.
import { appHead } from "../auth/pages/app-head.ts";

/** The public origin the pages name, e.g. https://www.sky-ai-brain.com. */
export interface PageContext {
  origin: string;
}

/** The repository's issues page: the public support and privacy contact. */
export const SUPPORT_URL = "https://github.com/hamilton-sky/sky-brain/issues";

export function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    ${appHead}
    <title>${title} · skybrain</title>
    <link rel="stylesheet" href="/public-pages/site.css" />
    <script src="/public-pages/site.js"></script>
  </head>
  <body>
<div class="wrap">
  <nav class="nav" aria-label="skybrain">
    <a class="wordmark" href="/sign-in"><span class="wm-sky">sky</span><span class="wm-brain">brain</span></a>
    <a class="btn btn-ghost btn-sm" href="/sign-in">Sign in</a>
  </nav>
  <main class="doc">
${body}
  </main>
  <footer class="foot">
    <a href="/docs">Docs</a>
    <a href="/privacy">Privacy policy</a>
    <a href="${SUPPORT_URL}">Support</a>
    <a href="https://github.com/hamilton-sky/sky-brain">Source code</a>
  </footer>
</div>
  </body>
</html>
`;
}
