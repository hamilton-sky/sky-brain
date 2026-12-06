import type { ApprovalRevision } from "@sky-brain/shared/approvals";
import type { Approval, ApprovalItem } from "./api.ts";

interface ReviewItem {
  approval: Approval;
  item: ApprovalItem;
}

interface ReviewGroup {
  key: string;
  items: ReviewItem[];
  conflict: boolean;
}

export function reviewGroups(list: Approval[]): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  for (const approval of list) {
    for (const item of approval.items) {
      const key =
        item.version_pin && item.operation && !item.review_incomplete
          ? JSON.stringify([
              approval.workspace_id,
              item.kind,
              item.id,
              item.version_pin,
              item.operation,
              item.save_to ?? item.memory_id,
              item.memory_type,
              item.revision && [
                item.revision.base_id,
                item.revision.base_version,
                item.revision.previous,
                item.revision.proposed,
              ],
              item.conflict && [item.conflict.id, item.conflict.version],
            ])
          : JSON.stringify([approval.id, item.kind, item.id]);
      const conflict =
        approval.status === "pending" && !item.changed && !!item.conflict;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push({ approval, item });
        existing.conflict ||= conflict;
      } else {
        groups.set(key, { key, items: [{ approval, item }], conflict });
      }
    }
  }
  return [...groups.values()].sort(
    (a, b) => Number(b.conflict) - Number(a.conflict),
  );
}

export function revisionChanges({ previous, proposed }: ApprovalRevision) {
  const before = previous.split("\n");
  const after = proposed.split("\n");
  let start = 0;
  let beforeEnd = before.length;
  let afterEnd = after.length;
  while (
    start < beforeEnd &&
    start < afterEnd &&
    before[start] === after[start]
  ) {
    start++;
  }
  while (
    start < beforeEnd &&
    start < afterEnd &&
    before[beforeEnd - 1] === after[afterEnd - 1]
  ) {
    beforeEnd--;
    afterEnd--;
  }
  const oldLines = before.slice(start, beforeEnd);
  const newLines = after.slice(start, afterEnd);
  const width = newLines.length + 1;
  // Bound the diff cost even for notes made up of many short lines.
  if ((oldLines.length + 1) * width > 250_000) {
    return { removed: oldLines.join("\n"), added: newLines.join("\n") };
  }
  const shared = new Uint16Array((oldLines.length + 1) * width);
  for (let row = oldLines.length - 1; row >= 0; row--) {
    for (let col = newLines.length - 1; col >= 0; col--) {
      const offset = row * width + col;
      shared[offset] =
        oldLines[row] === newLines[col]
          ? (shared[offset + width + 1] ?? 0) + 1
          : Math.max(shared[offset + width] ?? 0, shared[offset + 1] ?? 0);
    }
  }
  const removed: string[] = [];
  const added: string[] = [];
  let row = 0;
  let col = 0;
  while (row < oldLines.length && col < newLines.length) {
    const offset = row * width + col;
    if (oldLines[row] === newLines[col]) {
      row++;
      col++;
    } else if ((shared[offset + width] ?? 0) >= (shared[offset + 1] ?? 0)) {
      removed.push(oldLines[row++]!);
    } else {
      added.push(newLines[col++]!);
    }
  }
  removed.push(...oldLines.slice(row));
  added.push(...newLines.slice(col));
  return { removed: removed.join("\n"), added: added.join("\n") };
}
