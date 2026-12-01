// The brain view's words for its data (D78): part names, counts, item lines, links and what an
// agent does, in the person's language. brainData.ts keeps the data; this file says it.
import { isKey, type T } from "../i18n/index.ts";
import {
  agentLabel,
  type Part,
  type PartAgent,
  type PartData,
  type PartItem,
  type PartLink,
} from "./brainData.ts";

export const partName = (p: Part, t: T): string => t(`part.${p}`);

/** "Open the Board", or "Open Inbox". */
export const openText = (p: Part, t: T): string =>
  p === "work"
    ? t("brain.openBoard")
    : t("brain.open", { part: partName(p, t) });

/** "12 goals", "3 new", "50+ notes": `+` when the list was cut at its limit. */
export function countText(d: PartData, t: T): string {
  const n = `${d.count}${d.more ? "+" : ""}`;
  return t(`brain.count.${d.part}`, { count: d.count, n });
}

/** "fact · kept · claude.ai/po", or "goal · 2 of 5 tasks done". */
export function metaText(it: PartItem, t: T): string {
  const m = it.meta;
  if (m.of === "goal") {
    return m.draft
      ? t("brain.goalDraft")
      : t("brain.goalDone", { done: m.done, count: m.total });
  }
  const kind = `entryKind.${m.kind}`;
  const trust = `trust.${m.trust}`;
  const who =
    it.authorKind === "agent" ? agentLabel(it.author) : t("common.you");
  return [
    isKey(kind) ? t(kind) : m.kind,
    isKey(trust) ? t(trust) : m.trust,
    who,
  ].join(" · ");
}

export const linkText = (l: PartLink, t: T): string =>
  l.kind === "came"
    ? t("brain.cameFrom", { part: partName(l.from, t) })
    : t("brain.keptIn", { part: partName(l.to, t) });

/** "Working on …" for an agent holding a task, else "Wrote 3 here, last 5 min ago". */
export function doesText(
  a: PartAgent,
  t: T,
  ago: (iso: string) => string,
): string {
  return a.task !== null
    ? t("brain.workingOn", { task: a.task })
    : t("brain.wrote", { count: a.wrote, when: ago(a.last) });
}
