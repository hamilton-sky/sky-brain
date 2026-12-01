// Colour palettes (D79): a preferred one for dark and one for light, from panel-frame-ui's named
// palettes or sky-brain's own looks, Constellation Night and Dawn Star Chart, which stay the
// default. The light and dark theme moves between the two. Kept in this browser only; the key is
// the one public/theme-init.js reads before paint.
import { type Palette, PaletteProvider } from "panel-frame-ui";
import { type ReactNode, useMemo } from "react";
import { useT } from "./i18n/index.ts";

export const PALETTE = {
  type: "localStorage",
  key: "sky-brain-palette",
} as const;

/** sky-brain's own looks, as theme.css draws them; the swatches show these colours. */
export function ownPalettes(names: { night: string; dawn: string }): Palette[] {
  return [
    {
      id: "night",
      mode: "dark",
      name: names.night,
      preview: {
        background: "#0a0d26",
        surface: "#161b45",
        border: "rgba(190, 200, 255, 0.16)",
        text: "#eef1ff",
        muted: "#a9b0d6",
        accent: "#b9c6ff",
        green: "#7fd3a0",
        red: "#ff8a7e",
      },
    },
    {
      id: "dawn",
      mode: "light",
      name: names.dawn,
      preview: {
        background: "#eceff9",
        surface: "#ffffff",
        border: "rgba(23, 26, 58, 0.14)",
        text: "#171a3a",
        muted: "#4a4e72",
        accent: "#3d3fb8",
        green: "#22663f",
        red: "#b42318",
      },
    },
  ];
}

export function Palettes({ children }: { children: ReactNode }) {
  const t = useT();
  const own = useMemo(
    () =>
      ownPalettes({
        night: t("settings.paletteNight"),
        dawn: t("settings.paletteDawn"),
      }),
    [t],
  );
  return (
    <PaletteProvider own={own} persistence={PALETTE}>
      {children}
    </PaletteProvider>
  );
}
