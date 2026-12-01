// public/theme-init.js applies the saved theme and palette before paint (D79), in step with the
// library's palettes and the key the app's PaletteProvider saves under.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { builtInPalettes } from "panel-frame-ui";
import { describe, expect, it } from "vitest";
import { ownPalettes, PALETTE } from "./Palettes.tsx";

const script = readFileSync(
  new URL("../public/theme-init.js", import.meta.url),
  "utf8",
);

/** Runs public/theme-init.js with saved values and the device's dark setting. */
function run(saved: Record<string, string>, deviceDark = false) {
  const html: { dataset: Record<string, string> } = { dataset: {} };
  runInNewContext(script, {
    document: { documentElement: html },
    localStorage: { getItem: (key: string) => saved[key] ?? null },
    matchMedia: () => ({ matches: deviceDark }),
  });
  return html.dataset;
}

describe("theme-init.js", () => {
  it("applies the saved palette for the mode showing", () => {
    const saved = { "sky-brain-palette": "dracula,paper" };
    expect(run({ ...saved, "sky-brain-theme": "dark" })).toEqual({
      theme: "dark",
      palette: "dracula",
    });
    expect(run(saved)).toEqual({ theme: "light", palette: "paper" });
    expect(run(saved, true)).toEqual({ theme: "dark", palette: "dracula" });
  });

  it("leaves sky-brain's own look, and ignores a palette of the wrong mode", () => {
    expect(run({ "sky-brain-palette": "night,dawn" })).toEqual({
      theme: "light",
    });
    expect(run({ "sky-brain-palette": "paper,nord" })).toEqual({
      theme: "light",
    });
    expect(run({})).toEqual({ theme: "light" });
  });

  it("knows every named palette the library offers, under the app's key", () => {
    expect(PALETTE.key).toBe("sky-brain-palette");
    for (const { id, mode } of builtInPalettes) {
      const dark = mode === "dark";
      const saved = {
        "sky-brain-palette": dark ? `${id},dawn` : `night,${id}`,
      };
      expect(run(saved, dark).palette, id).toBe(id);
    }
  });

  it("offers sky-brain's own looks first, one for each mode", () => {
    const own = ownPalettes({ night: "Night", dawn: "Dawn" });
    expect(own.map(({ id, mode }) => `${mode}:${id}`)).toEqual([
      "dark:night",
      "light:dawn",
    ]);
  });
});
