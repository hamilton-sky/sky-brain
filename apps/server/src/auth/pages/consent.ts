// The consent page (spec.md Interfaces -> The pages, § UI). Served by routes.ts with
// `default-src 'self'`, so there is no inline script or style, and text is set only with
// textContent: the client name comes from a stranger's metadata document. It wears the entry
// page's look (D27): its stylesheet is /auth-pages/consent.css and a small star brain sits
// above the card. It is built per request in the person's language (D78); the script's own words
// come from data- attributes on <main>.
import type { Language } from "@sky-brain/shared/languages";
import { appHead } from "./app-head.ts";
import { brainScript } from "./brain-script.ts";
import { themeScript } from "./theme-script.ts";
import { style } from "./consent-style.ts";
import { prefsHtml, prefsScript } from "./prefs.ts";
import { pageWords } from "./words/index.ts";

export function html(language: Language): string {
  const { w, htmlAttrs } = pageWords(language);
  const app = `<span id="client-name" class="app">${w("anApp")}</span>`;
  return `<!doctype html>
<html ${htmlAttrs}>
  <head>
    <meta charset="utf-8" />
    ${appHead}
    <title>${w("consentTitle")}</title>
    <link rel="stylesheet" href="/auth-pages/consent.css" />
  </head>
  <body>
    <main class="wrap consent" data-an-app="${w("anApp")}" data-unknown-address="${w("unknownAddress")}"
      data-choose-brain="${w("chooseBrain")}" data-no-brains="${w("noBrains")}"
      data-sign-in-only="${w("signInOnly")}" data-signed-out="${w("maybeSignedOut")}" data-failed="${w("consentFailed")}">
      ${prefsHtml(w, language)}
      <span class="wordmark"><span class="wm-sky">sky</span><span class="wm-brain">brain</span></span>
      <canvas data-brain aria-hidden="true"></canvas>
      <section class="card" aria-labelledby="ask">
        <h1 id="ask">${w("consentAsk").replace("{app}", app)}</h1>
        <dl class="facts">
          <div><dt>${w("signedInAs")}</dt><dd id="email">${w("you")}</dd></div>
          <div><dt>${w("returnsTo")}</dt><dd id="redirect-host"></dd></div>
          <div><dt>${w("access")}</dt><dd id="scopes"></dd></div>
        </dl>
        <div class="brain-choice">
          <label for="workspace">${w("consentBrain")}</label>
          <select id="workspace" disabled required></select>
        </div>
        <div class="actions">
          <button type="button" id="deny" class="btn btn-ghost">${w("deny")}</button>
          <button type="button" id="allow" disabled class="btn btn-primary">${w("allow")}</button>
        </div>
        <p id="status" role="status"></p>
        <p class="fine">${w("consentFine")}</p>
      </section>
    </main>
    <script src="/auth-pages/consent.js" defer></script>
  </body>
</html>
`;
}

const consentScript = `"use strict";
(function () {
  var words = document.querySelector("main").dataset;
  var params = new URLSearchParams(location.search);
  var clientId = params.get("client_id") || "";
  var allow = document.getElementById("allow");
  var deny = document.getElementById("deny");
  var status = document.getElementById("status");
  var workspace = document.getElementById("workspace");
  var submitting = false;

  function updateAllow() {
    allow.disabled = submitting || !host || !workspace.value;
  }

  workspace.addEventListener("change", updateAllow);

  // The host comes from this page's own signed query, never from the client's metadata.
  var host = "";
  try {
    host = new URL(params.get("redirect_uri") || "").host;
  } catch (e) {
    host = "";
  }
  if (host) {
    document.getElementById("redirect-host").textContent = host;
  } else {
    document.getElementById("redirect-host").textContent = words.unknownAddress;
    allow.disabled = true;
  }

  var scopes = (params.get("scope") || "").split(" ").filter(function (s) {
    return s.indexOf("brain:") === 0;
  }).map(function (s) {
    return s.slice("brain:".length);
  });
  document.getElementById("scopes").textContent =
    scopes.length ? scopes.join(", ") : words.signInOnly;

  function getJson(path) {
    return fetch(path, { credentials: "same-origin" }).then(function (res) {
      if (!res.ok) throw new Error("request failed");
      return res.json();
    });
  }

  getJson("/api/auth/oauth2/public-client?client_id=" + encodeURIComponent(clientId))
    .then(function (client) {
      if (client && typeof client.client_name === "string" && client.client_name) {
        document.getElementById("client-name").textContent = client.client_name;
      }
    })
    .catch(function () {
      document.getElementById("client-name").textContent = words.anApp;
    });

  getJson("/api/auth/get-session")
    .then(function (session) {
      if (session && session.user && typeof session.user.email === "string") {
        document.getElementById("email").textContent = session.user.email;
      }
    })
    .catch(function () {
      status.textContent = words.signedOut;
    });

  getJson("/api/auth/consent-workspaces")
    .then(function (brains) {
      if (!brains.length) {
        status.textContent = words.noBrains;
        return;
      }
      if (brains.length > 1) {
        var placeholder = new Option(words.chooseBrain, "", true, true);
        placeholder.disabled = true;
        workspace.add(placeholder);
      }
      brains.forEach(function (brain) {
        workspace.add(new Option(brain.name, brain.id));
      });
      workspace.disabled = submitting;
      updateAllow();
    })
    .catch(function () {
      status.textContent = words.signedOut;
    });

  function answer(accept) {
    submitting = true;
    allow.disabled = true;
    deny.disabled = true;
    workspace.disabled = true;
    status.textContent = "";
    fetch("/api/auth/oauth2/consent", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "x-sky-brain-consent-workspace": workspace.value
      },
      body: JSON.stringify({ accept: accept, oauth_query: location.search.slice(1) })
    })
      .then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok || !body || typeof body.url !== "string") {
            throw new Error("consent failed");
          }
          location.assign(body.url);
        });
      })
      .catch(function () {
        submitting = false;
        status.textContent = words.failed;
        workspace.disabled = !workspace.options.length;
        updateAllow();
        deny.disabled = false;
      });
  }

  allow.addEventListener("click", function () {
    answer(true);
  });
  deny.addEventListener("click", function () {
    answer(false);
  });
})();
`;

export { style };
// The small star brain above the card comes first, so the page keeps a single script.
export const script = [
  themeScript,
  brainScript,
  consentScript,
  prefsScript,
].join("\n");
