// Sets lang and dir on <html> before the app paints, so a right-to-left page never flashes left
// to right (D78). A file, not an inline script, so a strict Content-Security-Policy can allow it.
// It is panel-frame-ui getLanguageBootstrapScript output (formatted) for the languages and key
// in src/i18n/index.ts; lang-init.test.ts runs it and checks the two agree.
/* global document */
(() => {
  const config = {
    persistence: {
      type: "localStorage",
      key: "sky-brain-lang",
      cookie: "sky-brain-lang",
    },
    languages: ["en", "he", "ar", "ru", "es"],
    fallback: "en",
    detect: true,
    rtl: ["he", "ar"],
  };
  const offered = config.languages;
  let choice = null;
  try {
    if (config.persistence.type === "localStorage") {
      choice = localStorage.getItem(config.persistence.key);
    } else if (config.persistence.type === "cookie") {
      const prefix = encodeURIComponent(config.persistence.name) + "=";
      const entry = document.cookie
        .split(";")
        .map((item) => item.trim())
        .find((item) => item.startsWith(prefix));
      choice = entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
    }
  } catch {
    // Storage refused: the browser's languages decide.
  }
  if (!choice || !offered.includes(choice)) {
    choice = null;
    if (config.detect) {
      const lower = offered.map((code) => code.toLowerCase());
      for (const wanted of navigator.languages || [navigator.language]) {
        const exact = lower.indexOf(wanted.toLowerCase());
        const base = wanted.split("-")[0].toLowerCase();
        const index =
          exact >= 0
            ? exact
            : lower.findIndex((code) => code.split("-")[0] === base);
        if (index >= 0) {
          choice = offered[index];
          break;
        }
      }
    }
  }
  choice = choice || config.fallback;
  document.documentElement.lang = choice;
  document.documentElement.dir = config.rtl.includes(choice) ? "rtl" : "ltr";
})();
