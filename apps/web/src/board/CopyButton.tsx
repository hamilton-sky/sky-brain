// A Copy button for the goal dialog: puts text on the clipboard and says "Copied" for a moment.
// `wide` shows its label beside the icon; otherwise it is a small icon button named by its label.
import { Button } from "panel-frame-ui";
import { useEffect, useState } from "react";
import { useT } from "../i18n/index.ts";

export function CopyButton(props: {
  label: string;
  text: () => string;
  wide?: boolean;
}) {
  const t = useT();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1500);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = () => {
    const clipboard = navigator.clipboard as Clipboard | undefined;
    if (!clipboard) return setState("failed");
    clipboard.writeText(props.text()).then(
      () => setState("copied"),
      () => setState("failed"),
    );
  };
  const said =
    state === "copied"
      ? t("copy.copied")
      : state === "failed"
        ? t("copy.failed")
        : null;
  return (
    <Button
      variant="quiet"
      className={props.wide ? "copy-button wide" : "copy-button icon-button"}
      aria-label={said ?? props.label}
      title={props.label}
      onClick={copy}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {state === "copied" ? (
          <path d="M4.5 10.5l3.5 3.5 7.5-8" />
        ) : (
          <>
            <rect x="7" y="7" width="9" height="9" rx="1.5" />
            <path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" />
          </>
        )}
      </svg>
      {props.wide && <span>{said ?? t("copy.all")}</span>}
    </Button>
  );
}
