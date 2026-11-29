// The memory type of an entry as a chip; for a person, a picker that saves the new type as a new
// version (D56). Sorting keeps the entry's trust: it is not approving the text.
import { useState } from "react";
import {
  MEMORY_TYPE_HINT,
  MEMORY_TYPE_LIST,
  typeLabel,
  type MemoryType,
} from "./memoryType.ts";

export function MemoryTypeChip(props: {
  type: MemoryType | null;
  /** Set to let the person change it. */
  onChange?: (type: MemoryType | null) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const { type, onChange } = props;
  const cls = `mt-chip mt-${type ?? "unsorted"}`;
  if (!onChange) {
    return (
      <span className={cls} title={type ? MEMORY_TYPE_HINT[type] : undefined}>
        {typeLabel(type)}
      </span>
    );
  }
  return (
    <select
      className={`${cls} mt-pick`}
      aria-label="Memory type"
      value={type ?? ""}
      disabled={busy}
      onChange={(e) => {
        const next = (e.target.value || null) as MemoryType | null;
        setBusy(true);
        void onChange(next).finally(() => setBusy(false));
      }}
    >
      <option value="">{typeLabel(null)}</option>
      {MEMORY_TYPE_LIST.map((t) => (
        <option key={t} value={t} title={MEMORY_TYPE_HINT[t]}>
          {typeLabel(t)}
        </option>
      ))}
    </select>
  );
}
