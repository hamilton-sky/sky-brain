// The memory type of an entry as a chip; for a person, a picker that saves the new type as a new
// version (D56). Sorting keeps the entry's trust: it is not approving the text.
import { useState } from "react";
import { useT } from "./i18n/index.ts";
import {
  MEMORY_TYPE_LIST,
  typeHint,
  typeLabel,
  type MemoryType,
} from "./memoryType.ts";

export function MemoryTypeChip(props: {
  type: MemoryType | null;
  /** Set to let the person change it. */
  onChange?: (type: MemoryType | null) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const t = useT();
  const { type, onChange } = props;
  const cls = `mt-chip mt-${type ?? "unsorted"}`;
  if (!onChange) {
    return (
      <span className={cls} title={type ? typeHint(type, t) : undefined}>
        {typeLabel(type, t)}
      </span>
    );
  }
  return (
    <select
      className={`${cls} mt-pick`}
      aria-label={t("memoryType.label")}
      value={type ?? ""}
      disabled={busy}
      onChange={(e) => {
        const next = (e.target.value || null) as MemoryType | null;
        setBusy(true);
        void onChange(next).finally(() => setBusy(false));
      }}
    >
      <option value="">{typeLabel(null, t)}</option>
      {MEMORY_TYPE_LIST.map((m) => (
        <option key={m} value={m} title={typeHint(m, t)}>
          {typeLabel(m, t)}
        </option>
      ))}
    </select>
  );
}
