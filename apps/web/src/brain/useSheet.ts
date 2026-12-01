// The brain view's panel as a sheet on a phone (D67): it rises over the drawing when the person
// taps or drags its handle up, or starts scrolling it, and drops back with the handle. On a wide
// screen the panel sits beside the drawing and none of this shows.
import { useRef, useState, type TouchEvent, type UIEvent } from "react";
import { useT } from "../i18n/index.ts";

const DRAG_PX = 30;

export function useSheet() {
  const t = useT();
  const [up, setUp] = useState(false);
  const from = useRef<number | null>(null);
  return {
    up,
    setUp,
    /** Props for the handle: tap toggles, a drag up or down sets it. */
    handle: {
      "aria-expanded": up,
      "aria-label": t(up ? "brain.sheetDown" : "brain.sheetUp"),
      onClick: () => setUp((v) => !v),
      onTouchStart: (e: TouchEvent) => {
        from.current = e.touches[0]?.clientY ?? null;
      },
      onTouchEnd: (e: TouchEvent) => {
        const start = from.current;
        from.current = null;
        const dy = (e.changedTouches[0]?.clientY ?? 0) - (start ?? 0);
        if (start === null || Math.abs(dy) < DRAG_PX) return;
        e.preventDefault();
        setUp(dy < 0);
      },
    },
    /** For the panel: scrolling its content raises the sheet. */
    onScroll: (e: UIEvent<HTMLElement>) => {
      if (!up && e.currentTarget.scrollTop > 8) setUp(true);
    },
  };
}
