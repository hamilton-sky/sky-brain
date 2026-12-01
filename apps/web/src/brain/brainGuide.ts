// What each part of the brain is, in the words of the sign-in page: the kind of memory, where it
// sits, the facts that set it apart, and the part of a person's own brain it copies. The brain
// view shows it whole on "About your brain" and per part when one is picked. The words live in
// the catalog as `guide.<part>.<field>` (D78).
import type { T } from "../i18n/index.ts";
import type { Part } from "./brainData.ts";

export interface PartGuide {
  /** The kind of memory and where it sits in the drawing. */
  kind: string;
  say: string;
  facts: [string, string][];
  example: string;
  /** The part of a person's brain it works like, and how. */
  head: string;
  headText: string;
}

const FACTS = ["howMany", "whoWrites", "fades"] as const;

export function partGuide(part: Part, t: T): PartGuide {
  return {
    kind: t(`guide.${part}.kind`),
    say: t(`guide.${part}.say`),
    facts: FACTS.map((f) => [t(`guide.${f}`), t(`guide.${part}.${f}`)]),
    example: t(`guide.${part}.example`),
    head: t(`guide.${part}.head`),
    headText: t(`guide.${part}.headText`),
  };
}
