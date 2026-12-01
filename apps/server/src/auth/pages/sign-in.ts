// The sign-in page (spec.md Interfaces -> The pages, § UI), which is also sky-brain's entry
// page: the 3D star brain, the sign-in button, and the four memory layers as rings with an
// explanation of each (D27). Served by routes.ts with `default-src 'self'`, so there is no
// inline script or style (the stylesheet is /auth-pages/sign-in.css), and text is set only
// with textContent. It is built per request in the person's language (D78); the script's own
// words come from data- attributes, so the script stays one file for every language.
import type { Language } from "@sky-brain/shared/languages";
import { appHead } from "./app-head.ts";
import { brainScript } from "./brain-script.ts";
import { themeScript } from "./theme-script.ts";
import { entryScript } from "./entry-script.ts";
import { style } from "./sign-in-style.ts";
import { prefsHtml, prefsScript } from "./prefs.ts";
import { pageWords } from "./words/index.ts";

/** The chips, rings and parts in the order the page shows them. */
const PARTS = ["core", "work", "short", "long"] as const;
type Part = (typeof PARTS)[number];
/** Each part's section id, which entry-script.ts scrolls to. */
const PART_ID: Record<Part, string> = {
  core: "about-me",
  work: "board",
  short: "inbox",
  long: "long-term",
};

export function html(language: Language): string {
  const { w, htmlAttrs } = pageWords(language);
  const part = (p: Part) => `
    <article class="part ${p}" id="${PART_ID[p]}" aria-labelledby="${PART_ID[p]}-h">
      <div class="part-main">
        <p class="eyebrow"><span class="sw ${p}"></span> ${w(`${p}Kind`)}</p>
        <h3 id="${PART_ID[p]}-h">${w(p)}</h3>
        <p class="say">${w(`${p}Say`)}</p>
        <dl class="facts">
          <dt>${w("howMany")}</dt><dd>${w(`${p}HowMany`)}</dd>
          <dt>${w("whoWrites")}</dt><dd>${w(`${p}Who`)}</dd>
          <dt>${w("fades")}</dt><dd>${w(`${p}Fades`)}</dd>
        </dl>
        <p class="example"><b>${w("example")}</b> ${w(`${p}Example`)}</p>
      </div>
      <aside class="inhead">
        <p class="eyebrow">${w("inHead")}</p>
        <p class="inhead-t">${w(`${p}Head`)}</p>
        <p class="muted">${w(`${p}HeadText`)}</p>
        <a class="back" href="#layers">${w("backToLayers")}</a>
      </aside>
    </article>`;
  const step = (n: 1 | 2 | 3 | 4, chip: Part) =>
    `<li class="step"><span class="num">${w("step", { n: String(n) })}</span><span class="chip ${chip}">${w(chip)}</span><h3>${w(`step${n}Title`)}</h3><p>${w(`step${n}Text`)}</p></li>`;
  return `<!doctype html>
<html ${htmlAttrs}>
  <head>
    <meta charset="utf-8" />
    ${appHead}
    <title>${w("signInTitle")}</title>
    <link rel="stylesheet" href="/auth-pages/sign-in.css" />
  </head>
  <body>
<div class="wrap">
  <nav class="nav" aria-label="${w("nav")}">
    <a class="wordmark" href="#top"><span class="wm-sky">sky</span><span class="wm-brain">brain</span></a>
    <div class="prefs-row">
      ${prefsHtml(w, language)}
      <a class="btn btn-ghost btn-sm" href="#top">${w("navSignIn")}</a>
    </div>
  </nav>

  <header class="hero" id="top">
    <canvas id="brain" data-brain data-regions="on" role="img" aria-label="${w("brainLabel")}"></canvas>
    <div class="legend" role="group" aria-label="${w("partsLabel")}">
      <span class="chip-link core" data-layer="core" tabindex="0"><span class="sw core"></span>${w("core")}</span>
      <span class="chip-link work" data-layer="work" tabindex="0"><span class="sw work"></span>${w("work")}</span>
      <span class="chip-link short" data-layer="short" tabindex="0"><span class="sw short"></span>${w("short")}</span>
      <span class="chip-link long" data-layer="long" tabindex="0"><span class="sw long"></span>${w("long")}</span>
    </div>
    <h1>${w("heroTitle")}</h1>
    <p class="lede">${w("heroLede")}</p>
    <section id="sign-in" class="signin">
      <div class="ctas">
        <button type="button" id="perminister" class="btn btn-primary btn-star">${w("signInWith")}</button>
        <a class="btn btn-ghost" href="#layers">${w("seeHow")}</a>
      </div>
      <p id="status" role="status" data-failed="${w("signInFailed")}"></p>
      <p class="fine">${w("freeToJoin")}</p>
    </section>
    <section id="no-access" class="signin noaccess" hidden>
      <h2>${w("noAccess")}</h2>
      <p class="muted">${w("noAccessText")}</p>
      <button type="button" id="try-another" class="btn btn-ghost">${w("tryAnother")}</button>
    </section>
  </header>

  <section class="block" id="layers" aria-labelledby="layers-h">
    <div class="block-head">
      <p class="eyebrow">${w("layersEyebrow")}</p>
      <h2 id="layers-h">${w("layersTitle")}</h2>
      <p class="muted">${w("layersText")}</p>
    </div>
    <div class="layers-grid">
      <svg class="stack rings" viewBox="0 0 400 224" role="group" aria-label="${w("ringsLabel")}">
        <defs><radialGradient id="core-glow"><stop offset="0" class="cg-in"/><stop offset="1" class="cg-out"/></radialGradient></defs>
        <g class="layer long" data-layer="long" tabindex="0" role="button" aria-label="${w("long")}"><g class="g">
        <path class="plane" fill-rule="evenodd" d="M8,112 a192,96.0 0 1,0 384,0 a192,96.0 0 1,0 -384,0 Z M64,112 a136,68.0 0 1,0 272,0 a136,68.0 0 1,0 -272,0 Z"/>
        <text class="lbl" x="200" y="198.5" text-anchor="middle">${w("long")}</text>
        <text class="lbl-sub" x="200" y="34.0" text-anchor="middle">${w("ringLong")}</text>
        </g></g>
        <g class="layer short" data-layer="short" tabindex="0" role="button" aria-label="${w("ringShortLabel")}"><g class="g">
        <path class="plane" fill-rule="evenodd" d="M64,112 a136,68.0 0 1,0 272,0 a136,68.0 0 1,0 -272,0 Z M112,112 a88,44.0 0 1,0 176,0 a88,44.0 0 1,0 -176,0 Z"/>
        <text class="lbl" x="200" y="172.5" text-anchor="middle">${w("short")}</text>
        <text class="lbl-sub" x="200" y="60.0" text-anchor="middle">${w("ringShort")}</text>
        </g></g>
        <g class="layer work" data-layer="work" tabindex="0" role="button" aria-label="${w("ringWorkLabel")}"><g class="g">
        <path class="plane" fill-rule="evenodd" d="M112,112 a88,44.0 0 1,0 176,0 a88,44.0 0 1,0 -176,0 Z M158,112 a42,21.0 0 1,0 84,0 a42,21.0 0 1,0 -84,0 Z"/>
        <text class="lbl" x="200" y="149.0" text-anchor="middle">${w("work")}</text>
        <text class="lbl-sub" x="200" y="83.5" text-anchor="middle">${w("ringWork")}</text>
        </g></g>
        <g class="layer core" data-layer="core" tabindex="0" role="button" aria-label="${w("ringCoreLabel")}"><g class="g">
        <ellipse class="glow" cx="200" cy="112" rx="60" ry="30" fill="url(#core-glow)"/>
        <path class="plane" d="M158,112 a42,21.0 0 1,0 84,0 a42,21.0 0 1,0 -84,0 Z"/>
        <text class="lbl" x="200" y="113" text-anchor="middle">${w("core")}</text>
        <text class="lbl-sub" x="200" y="125" text-anchor="middle">${w("ringCore")}</text>
        </g></g>
        <g class="orbits" aria-hidden="true">
        <circle class="mem" r="2.2"><animateMotion dur="14s" begin="0s" repeatCount="indefinite" path="M265,112 a65,32.5 0 1,1 -130,0 a65,32.5 0 1,1 130,0"/></circle>
        <circle class="mem" r="2.2"><animateMotion dur="14s" begin="-7s" repeatCount="indefinite" path="M265,112 a65,32.5 0 1,1 -130,0 a65,32.5 0 1,1 130,0"/></circle>
        <circle class="mem" r="2.2"><animateMotion dur="22s" begin="-3s" repeatCount="indefinite" path="M312,112 a112,56.0 0 1,1 -224,0 a112,56.0 0 1,1 224,0"/></circle>
        <circle class="mem" r="2.2"><animateMotion dur="22s" begin="-14s" repeatCount="indefinite" path="M312,112 a112,56.0 0 1,1 -224,0 a112,56.0 0 1,1 224,0"/></circle>
        <circle class="mem" r="2.2"><animateMotion dur="34s" begin="-5s" repeatCount="indefinite" path="M364,112 a164,82.0 0 1,1 -328,0 a164,82.0 0 1,1 328,0"/></circle>
        <circle class="mem" r="2.2"><animateMotion dur="34s" begin="-17s" repeatCount="indefinite" path="M364,112 a164,82.0 0 1,1 -328,0 a164,82.0 0 1,1 328,0"/></circle>
        <circle class="mem" r="2.2"><animateMotion dur="34s" begin="-28s" repeatCount="indefinite" path="M364,112 a164,82.0 0 1,1 -328,0 a164,82.0 0 1,1 328,0"/></circle>
        </g></svg>
      <p class="rings-note muted">${w("ringsNote")}</p>
    </div>
    <div class="parts">
${PARTS.map(part).join("")}
    </div>
  </section>

  <section class="block" aria-labelledby="journey-h">
    <div class="block-head">
      <p class="eyebrow">${w("journeyEyebrow")}</p>
      <h2 id="journey-h">${w("journeyTitle")}</h2>
      <p class="muted">${w("journeyText")}</p>
    </div>
    <ol class="steps">
      ${step(1, "short")}
      ${step(2, "work")}
      ${step(3, "short")}
      ${step(4, "long")}
    </ol>
  </section>

  <section class="block" aria-labelledby="trust-h">
    <div class="block-head">
      <p class="eyebrow">${w("trustEyebrow")}</p>
      <h2 id="trust-h">${w("trustTitle")}</h2>
    </div>
    <div class="trust">
      <div><h3>${w("trust1Title")}</h3><p>${w("trust1Text")}</p>
        <div class="levels"><span class="lv">${w("quarantined")}</span><span class="lv">${w("proposed")}</span><span class="lv ok">${w("approved")}</span></div></div>
      <div><h3>${w("trust2Title")}</h3><p>${w("trust2Text")}</p></div>
      <div><h3>${w("trust3Title")}</h3><p>${w("trust3Text")}</p></div>
    </div>
    <div class="tools" aria-label="${w("worksWith")}">
      <span class="tool">Claude</span><span class="tool">claude.ai</span><span class="tool">Codex</span><span class="tool">Pathly</span><span class="tool">${w("anyMcp")}</span>
    </div>
  </section>

  <section class="final" aria-labelledby="final-h">
    <h2 id="final-h">${w("finalTitle")}</h2>
    <p class="muted">${w("finalText")}</p>
    <a class="btn btn-primary btn-star" href="#top">${w("signInWith")}</a>
  </section>
  <p class="foot">${w("foot")}</p>
</div>
    <script src="/auth-pages/sign-in.js" defer></script>
  </body>
</html>
`;
}

const signInScript = `"use strict";
(function () {
  var params = new URLSearchParams(location.search);
  var signIn = document.getElementById("sign-in");
  var button = document.getElementById("perminister");
  var status = document.getElementById("status");
  var noAccess = document.getElementById("no-access");
  var tryAnother = document.getElementById("try-another");

  // Any error Better Auth sends back (no_access, email_not_found, invalid_code, ...) means
  // this account got no session here.
  if (params.has("error")) {
    noAccess.hidden = false;
    signIn.hidden = true;
  }

  tryAnother.addEventListener("click", function () {
    params.delete("error");
    params.delete("error_description");
    var rest = params.toString();
    location.assign("/sign-in" + (rest ? "?" + rest : ""));
  });

  button.addEventListener("click", function () {
    button.disabled = true;
    status.textContent = "";
    var oauthQuery = location.search.slice(1);
    // A refusal comes back to this page with the client's request kept, so "Try another
    // account" can still finish the connection.
    var body = {
      provider: "perminister",
      callbackURL: "/",
      errorCallbackURL: oauthQuery ? "/sign-in?" + oauthQuery : "/sign-in"
    };
    if (oauthQuery) body.oauth_query = oauthQuery;
    fetch("/api/auth/sign-in/social", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    })
      .then(function (res) {
        return res.json().then(function (answer) {
          if (!res.ok || !answer || typeof answer.url !== "string") {
            throw new Error("sign-in did not start");
          }
          location.assign(answer.url);
        });
      })
      .catch(function () {
        status.textContent = status.getAttribute("data-failed");
        button.disabled = false;
      });
  });
})();
`;

export { style };
export const script = [
  themeScript,
  brainScript,
  entryScript,
  signInScript,
  prefsScript,
].join("\n");
