// The documents attached to a goal, as the goal's dialog lists them: title, summary and trust;
// Open reads one full screen, Remove takes it off the goal (the document itself stays).
import { Badge, Button } from "panel-frame-ui";
import type { EntryTrust, GoalDocument } from "../api.ts";
import { useT } from "../i18n/index.ts";

type Tone = "neutral" | "success" | "warning" | "danger" | "accent";
/** The badge tone of each trust; its name is `trust.<trust>` in the catalog. */
export const TRUST_TONE: Record<EntryTrust, Tone> = {
  proposed: "warning",
  approved: "success",
  rejected: "neutral",
  quarantined: "danger",
};

export const DOC_ICON = (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="doc-icon">
    <path d="M5.5 2.5h6l3.5 3.5v11a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1v-13.5a1 1 0 0 1 1-1z" />
    <path d="M11.5 2.5V6H15M7.5 10h5M7.5 13h5" />
  </svg>
);

export function DocList(props: {
  docs: GoalDocument[];
  busy: boolean;
  onOpen: (entryId: string) => void;
  onRemove?: (entryId: string) => void;
}) {
  const t = useT();
  if (props.docs.length === 0) return null;
  return (
    <section className="docs" aria-label={t("docs.title")}>
      <h3 className="docs-h">{t("docs.title")}</h3>
      <ul className="doc-list">
        {props.docs.map((d) => {
          return (
            <li key={d.entry_id} className="doc">
              <button
                type="button"
                className="doc-open"
                onClick={() => props.onOpen(d.entry_id)}
              >
                {DOC_ICON}
                <span className="doc-title" dir="auto">
                  {d.title}
                </span>
                <Badge tone={TRUST_TONE[d.trust]}>
                  {t(`trust.${d.trust}`)}
                </Badge>
              </button>
              <p className="doc-sum">
                {d.trust === "quarantined" ? t("docs.held") : d.summary}
              </p>
              <span className="doc-row">
                <Button
                  variant="secondary"
                  className="small-button"
                  onClick={() => props.onOpen(d.entry_id)}
                >
                  {t("docs.open")}
                </Button>
                {props.onRemove && (
                  <Button
                    variant="secondary"
                    className="small-button"
                    disabled={props.busy}
                    onClick={() => props.onRemove?.(d.entry_id)}
                  >
                    {t("docs.remove")}
                  </Button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
