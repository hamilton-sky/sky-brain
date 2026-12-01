// "Quick add" suggestions under a list (roles, hats): small chips that wrap onto as many lines
// as they need, set apart from the list above by a dashed rule.
import { Button } from "panel-frame-ui";
import { useT } from "./i18n/index.ts";

export function QuickAdd(props: {
  items: { key: string; label: string; hint?: string }[];
  onAdd: (key: string) => void;
}) {
  const t = useT();
  if (props.items.length === 0) return null;
  return (
    <div className="quick-add">
      <span className="quick-add-label">{t("common.quickAdd")}</span>
      <div className="quick-add-chips">
        {props.items.map((x) => (
          <Button
            key={x.key}
            variant="quiet"
            className="chip-button"
            title={x.hint}
            onClick={() => props.onAdd(x.key)}
          >
            <span aria-hidden="true">+</span> {x.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
