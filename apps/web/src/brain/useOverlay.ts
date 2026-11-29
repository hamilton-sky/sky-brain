// The overlay's state for a star brain canvas (brain view and About page), and the Connections
// switch kept in step with it.
import { useEffect, useRef, useState } from "react";
import { PART_NAMES, PARTS } from "./brainData.ts";
import type { OverlayState } from "./brainOverlay.ts";

export function useOverlay() {
  const overlay = useRef<OverlayState>({
    labels: Object.fromEntries(
      PARTS.map((p) => [p, { name: PART_NAMES[p], count: "" }]),
    ) as OverlayState["labels"],
    waiting: {},
    link: null,
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
    flows: false,
  });
  const [flows, setFlows] = useState(false);
  useEffect(() => {
    overlay.current.flows = flows;
  }, [flows]);
  return { overlay, flows, setFlows };
}
