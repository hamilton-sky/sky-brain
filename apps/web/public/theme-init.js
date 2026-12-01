// Applies the theme the person picked (light, dark or system) before the app paints, then the
// palette they prefer for that mode (D79). It is a file, not an inline script, so a strict
// Content-Security-Policy can allow it. The keys are the ones the app's ThemeProvider and
// PaletteProvider use: "sky-brain-theme" (the sign-in and consent pages read it too) and
// "sky-brain-palette" ("dark,light"). Only panel-frame-ui's named palettes set data-palette;
// sky-brain's own looks leave it unset. A test keeps PALETTES in step with the library.
/* global document, matchMedia */
(function () {
  var PALETTES = {
    dark: ["nord", "mocha", "solarized", "dracula", "rose-pine"],
    light: ["solarized-light", "latte", "paper", "rose-pine-dawn", "mint"],
  };
  var root = document.documentElement;
  var dark = matchMedia("(prefers-color-scheme: dark)").matches;
  var theme = null;
  var palettes = null;
  try {
    theme = localStorage.getItem("sky-brain-theme");
    palettes = localStorage.getItem("sky-brain-palette");
  } catch {
    // Storage refused: the device setting and sky-brain's own look apply.
  }
  var mode =
    theme === "light" || theme === "dark" ? theme : dark ? "dark" : "light";
  root.dataset.theme = mode;
  var id = (palettes || "").split(",")[mode === "dark" ? 0 : 1];
  if (PALETTES[mode].indexOf(id) >= 0) root.dataset.palette = id;
})();
