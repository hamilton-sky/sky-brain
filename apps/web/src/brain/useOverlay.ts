// The overlay's state for a star brain canvas (brain view and About page), and the Connections
// switch kept in step with it. The canvas draws words it is given, so they follow the language.
import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n/index.ts";
import { PARTS } from "./brainData.ts";
import { FLOWS, type OverlayState } from "./brainOverlay.ts";
import { partName } from "./brainText.ts";

export function useOverlay() {
  const t = useT();
  const overlay = useRef<OverlayState>({
    labels: Object.fromEntries(
      PARTS.map((p) => [p, { name: "", count: "" }]),
    ) as OverlayState["labels"],
    flowLabels: [],
    link: null,
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
    flows: false,
    live: [],
  });
  const [flows, setFlows] = useState(false);
  useEffect(() => {
    overlay.current.flows = flows;
  }, [flows]);
  useEffect(() => {
    for (const p of PARTS) overlay.current.labels[p].name = partName(p, t);
    overlay.current.flowLabels = FLOWS.map((fl) => t(fl.label));
  }, [t]);
  return { overlay, flows, setFlows };
}
