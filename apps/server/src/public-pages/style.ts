// The look of the public pages (/privacy, /docs): the auth pages' Constellation Night base
// (D27, D28) plus a readable column for long text. Served as /public-pages/site.css, since the
// pages allow no inline style.
import { baseStyle } from "../auth/pages/base-style.ts";

export const style = `${baseStyle}
.doc { max-width: 760px; margin: 0 auto; padding: 8px 0 64px; }
.doc h1 { font-size: clamp(30px, 5vw, 42px); letter-spacing: -0.02em; margin: 12px 0 8px; }
.doc h2 { font-size: 22px; margin: 36px 0 10px; }
.doc h3 { font-size: 17px; margin: 22px 0 6px; }
.doc p, .doc ul, .doc ol, .doc table { margin: 0 0 12px; }
.doc ul, .doc ol { padding-inline-start: 22px; }
.doc li { margin: 4px 0; }
.doc code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.92em;
  background: var(--card-bg); border: 1px solid var(--rule); border-radius: 6px; padding: 1px 6px;
  overflow-wrap: anywhere; }
.doc pre { background: var(--card-bg); border: 1px solid var(--rule); border-radius: 10px; padding: 12px 14px;
  overflow-x: auto; margin: 0 0 12px; }
.doc pre code { border: 0; background: none; padding: 0; }
.doc table { width: 100%; border-collapse: collapse; font-size: 15px; }
.doc th, .doc td { text-align: start; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid var(--rule); }
.doc a { color: var(--accent); }
.doc .updated { color: var(--muted); font-size: 14px; }
.card { background: var(--card-bg); border: 1px solid var(--card-border); border-radius: 14px;
  padding: 16px 18px; margin: 0 0 12px; box-shadow: 0 10px 30px -20px var(--card-edge); }
.foot { border-top: 1px solid var(--rule); padding: 18px 0 32px; display: flex; flex-wrap: wrap; gap: 18px;
  font-size: 14px; color: var(--muted); }
.foot a { color: var(--muted); }
`;
