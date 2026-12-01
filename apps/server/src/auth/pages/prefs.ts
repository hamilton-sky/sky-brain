// The language and theme pickers on the sign-in and consent pages (D78), in the look of the app's
// compact pickers. Picking a language saves it where the app reads it (localStorage and cookie
// `sky-brain-lang`), marks it unsaved so the app sends it to the account after sign-in, and
// reloads the page in it. Picking a theme saves `sky-brain-theme` and applies at once. No inline
// script or style: the markup is here, the script is part of each page's one script, and the
// style is appended to each page's stylesheet.
import {
  LANGUAGE_COOKIE,
  LANGUAGE_NAMES,
  LANGUAGE_UNSAVED_KEY,
  LANGUAGES,
  dirOf,
  type Language,
} from "@sky-brain/shared/languages";
import type { pageWords } from "./words/index.ts";

type W = ReturnType<typeof pageWords>["w"];

/** The two pickers; the theme's current value is set by the script, which can read storage. */
export function prefsHtml(w: W, language: Language): string {
  const languages = LANGUAGES.map(
    (code) =>
      `<option value="${code}" lang="${code}" dir="${dirOf(code)}"${code === language ? " selected" : ""}>${LANGUAGE_NAMES[code]}</option>`,
  ).join("");
  return `<div class="prefs">
      <span class="pick"><select id="pick-lang" aria-label="${w("language")}">${languages}</select></span>
      <span class="pick"><select id="pick-theme" aria-label="${w("theme")}">
        <option value="system">${w("themeSystem")}</option>
        <option value="light">${w("themeLight")}</option>
        <option value="dark">${w("themeDark")}</option>
      </select></span>
    </div>`;
}

export const prefsScript = `"use strict";
(function () {
  var lang = document.getElementById("pick-lang");
  var theme = document.getElementById("pick-theme");
  if (!lang || !theme) return;
  try {
    var saved = localStorage.getItem("sky-brain-theme");
    theme.value = saved === "light" || saved === "dark" ? saved : "system";
  } catch (e) {
    theme.value = "system";
  }
  theme.addEventListener("change", function () {
    document.documentElement.setAttribute("data-theme", theme.value);
    try {
      localStorage.setItem("sky-brain-theme", theme.value);
    } catch (e) {
      // Storage refused: the theme applies to this page only.
    }
  });
  lang.addEventListener("change", function () {
    var code = lang.value;
    try {
      localStorage.setItem(${JSON.stringify(LANGUAGE_COOKIE)}, code);
      localStorage.setItem(${JSON.stringify(LANGUAGE_UNSAVED_KEY)}, "1");
    } catch (e) {
      // Storage refused: the cookie still carries the pick to the server.
    }
    document.cookie = ${JSON.stringify(LANGUAGE_COOKIE)} + "=" + encodeURIComponent(code) +
      "; Path=/; Max-Age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    location.reload();
  });
})();
`;

export const prefsStyle = `
/* language and theme pickers */
.prefs, .prefs-row { display: flex; align-items: center; gap: 8px; }
.pick { position: relative; display: inline-flex; }
.pick select {
  appearance: none; -webkit-appearance: none; min-height: 36px;
  padding-block: 6px; padding-inline: 12px 30px; border-radius: 999px;
  border: 1px solid var(--ghost-border); background: transparent; color: var(--text);
  font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
}
.pick select:hover { background: var(--ghost-hover); }
.pick select:focus-visible { outline: 2px solid var(--ring); outline-offset: 3px; }
.pick select option { color: var(--text); background: var(--sky-mid); }
/* The chevron is drawn, not an image: the page's policy allows no data: URLs. */
.pick::after {
  content: ""; position: absolute; inset-inline-end: 13px; top: 50%; width: 6px; height: 6px;
  border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;
  transform: translateY(-70%) rotate(45deg); pointer-events: none; color: var(--muted);
}
.consent .prefs { justify-self: end; }
@media (max-width: 520px) {
  .nav .btn-sm { display: none; }
  .pick select { font-size: 13px; padding-inline: 10px 26px; }
}
`;
