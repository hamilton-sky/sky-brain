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
      data-sign-in-only="${w("signInOnly")}" data-signed-out="${w("maybeSignedOut")}" data-failed="${w("consentFailed")}"
      data-expired="${w("consentExpired")}" data-saving="${w("consentSaving")}" data-returning="${w("consentReturning")}"
      data-brain-unavailable="${w("consentBrainUnavailable")}">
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
          <span class="brain-select">
            <select id="workspace" disabled required></select>
          </span>
        </div>
        <div class="actions">
          <button type="button" id="deny" disabled class="btn btn-ghost">${w("deny")}</button>
          <button type="button" id="allow" disabled class="btn btn-primary">${w("allow")}</button>
        </div>
        <p id="status" role="status"></p>
        <div class="recovery" id="recovery" hidden>
          <a id="resume-sign-in" class="btn btn-ghost" href="/sign-in" hidden>${w("consentSignIn")}</a>
          <button type="button" id="retry" class="btn btn-ghost" hidden>${w("consentRetry")}</button>
        </div>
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
  var recoveryActions = document.getElementById("recovery");
  var retry = document.getElementById("retry");
  var signIn = document.getElementById("resume-sign-in");
  var submitting = false;
  var canAnswer = false;
  var callback = null;
  try {
    callback = new URL(params.get("redirect_uri") || "");
  } catch (e) {
    // A malformed address cannot be submitted.
  }
  var host = callback && (callback.host || callback.protocol.slice(0, -1));
  document.getElementById("redirect-host").textContent = host || words.unknownAddress;

  function expired() {
    return !params.get("sig") || !(Number(params.get("exp")) * 1000 >= Date.now());
  }

  function updateControls() {
    var disabled = submitting || !canAnswer;
    workspace.disabled = disabled || !workspace.options.length;
    allow.disabled = disabled || !workspace.value;
    deny.disabled = disabled;
  }

  function recovery(message, action) {
    status.textContent = message;
    recoveryActions.hidden = !action;
    retry.hidden = action !== "retry";
    signIn.hidden = action !== "sign-in";
  }

  function stop(message, action) {
    submitting = false;
    canAnswer = false;
    updateControls();
    recovery(message, action);
  }

  workspace.addEventListener("change", updateControls);

  var scopes = (params.get("scope") || "").split(" ").filter(function (s) {
    return s.indexOf("brain:") === 0;
  }).map(function (s) {
    return s.slice("brain:".length);
  });
  document.getElementById("scopes").textContent =
    scopes.length ? scopes.join(", ") : words.signInOnly;

  function getJson(path) {
    return fetch(path, { credentials: "same-origin" }).then(function (res) {
      if (!res.ok) throw { status: res.status };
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
    .catch(function () {});

  function loadBrains(message) {
    if (expired() || !host) {
      stop(words.expired);
      return;
    }
    var selected = workspace.value;
    canAnswer = false;
    updateControls();
    recovery("");
    getJson("/api/auth/consent-workspaces")
      .then(function (brains) {
        workspace.replaceChildren();
        if (brains.length > 1) {
          var placeholder = new Option(words.chooseBrain, "", true, true);
          placeholder.disabled = true;
          workspace.add(placeholder);
        }
        brains.forEach(function (brain) {
          workspace.add(new Option(brain.name, brain.id));
        });
        if (brains.some(function (brain) { return brain.id === selected; })) {
          workspace.value = selected;
        }
        canAnswer = true;
        updateControls();
        recovery(brains.length ? (message || "") : words.noBrains);
      })
      .catch(function (error) {
        if (error.status === 401) {
          stop(words.signedOut, "sign-in");
        } else {
          stop(words.failed, "retry");
        }
      });
  }

  function destination(url) {
    if (typeof url !== "string") return null;
    var next = new URL(url, location.origin);
    // The server already checked registration; only follow its result for the signed callback
    // or its local sign-in page. Native apps may use private URI schemes.
    if (["javascript:", "data:", "vbscript:"].includes(next.protocol)) return null;
    if (next.origin === location.origin && next.pathname === "/sign-in") return next;
    if (callback && next.protocol === callback.protocol && next.host === callback.host &&
        next.pathname === callback.pathname && !next.username && !next.password) return next;
    return null;
  }

  signIn.href = "/sign-in" + location.search;
  retry.addEventListener("click", function () { loadBrains(); });
  loadBrains();

  function answer(accept) {
    if (expired()) {
      stop(words.expired);
      return;
    }
    submitting = true;
    updateControls();
    recovery(words.saving);
    fetch("/api/auth/oauth2/consent", {
      method: "POST",
      credentials: "same-origin",
      redirect: "error",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "x-sky-brain-consent-workspace": workspace.value
      },
      body: JSON.stringify({ accept: accept, oauth_query: location.search.slice(1) })
    })
      .then(function (res) {
        if (res.status === 401) {
          stop(words.signedOut, "sign-in");
          return;
        }
        return res.json().then(function (body) {
          if (body && body.error === "invalid_signature") {
            stop(words.expired);
            return;
          }
          if (body && body.code === "workspace_unavailable") {
            submitting = false;
            loadBrains(words.brainUnavailable);
            return;
          }
          var next = res.ok && body && body.redirect === true && destination(body.url);
          if (!next) throw new Error("consent failed");
          recovery(words.returning);
          location.assign(next.href);
        });
      })
      .catch(function () {
        submitting = false;
        updateControls();
        recovery(words.failed);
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
