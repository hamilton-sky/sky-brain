// A goal card's hover summary, drawn in a portal on <body> with fixed position, so no column,
// board or the app frame's overflow clip can cut it (the frame clips at the end of short pages).
// It opens below the card, flips above when below has no room, and otherwise takes the side with
// more room and shrinks to fit inside the window.
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Header height to keep clear when the summary opens above a card. */
const TOP_CLEAR = 72;
/** Space between the card and the summary, and from the window's edges. */
const GAP = 6;
const EDGE = 8;
/** The tallest the summary grows; the CSS clamps its text to fit. */
const MAX = 320;

export interface Placement {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/** Where the summary goes for a card, given the summary's natural height and the window. */
export function place(
  card: { top: number; bottom: number; left: number; width: number },
  height: number,
  win: { width: number; height: number },
): Placement {
  const width = Math.max(120, Math.min(card.width - 16, win.width - 2 * EDGE));
  const left = Math.max(
    EDGE,
    Math.min(card.left + 8, win.width - EDGE - width),
  );
  const need = Math.min(height, MAX);
  const below = win.height - EDGE - (card.bottom + GAP);
  const above = card.top - GAP - TOP_CLEAR;
  if (below >= need || below >= above)
    return {
      left,
      width,
      top: card.bottom + GAP,
      maxHeight: Math.max(0, Math.min(MAX, below)),
    };
  return {
    left,
    width,
    bottom: win.height - (card.top - GAP),
    maxHeight: Math.max(0, Math.min(MAX, above)),
  };
}

export function GoalPeek(props: {
  id: string;
  /** The card's wrapper, to measure. */
  anchor: RefObject<HTMLElement | null>;
  shown: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const peek = ref.current;
    const card = props.anchor.current;
    if (!props.shown || !peek || !card) return;
    const r = card.getBoundingClientRect();
    // Measure at the card's width with no height cap, then place.
    peek.style.width = `${Math.max(120, r.width - 16)}px`;
    peek.style.maxHeight = "none";
    const p = place(r, peek.scrollHeight, {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    });
    Object.assign(peek.style, {
      left: `${p.left}px`,
      width: `${p.width}px`,
      top: p.top === undefined ? "auto" : `${p.top}px`,
      bottom: p.bottom === undefined ? "auto" : `${p.bottom}px`,
      maxHeight: `${p.maxHeight}px`,
    });
    peek.classList.toggle("above", p.top === undefined);
  }, [props.shown, props.anchor]);
  return createPortal(
    <div
      ref={ref}
      className={props.shown ? "gc-peek open" : "gc-peek"}
      role="tooltip"
      id={props.id}
    >
      {props.children}
    </div>,
    document.body,
  );
}
