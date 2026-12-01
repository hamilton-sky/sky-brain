// The About page's parts as one table: a column per part and a row per fact, so the four parts can
// be compared side by side (the other view is a card per part).
import { useT, type Key, type T } from "../i18n/index.ts";
import { PARTS, type Part } from "./brainData.ts";
import { partGuide, type PartGuide } from "./brainGuide.ts";
import { partName } from "./brainText.ts";

const ROWS: [Key | number, (g: PartGuide) => string][] = [
  ["about.kind", (g) => g.kind],
  ["about.holds", (g) => g.say],
  ...[0, 1, 2].map(
    (i) =>
      [i, (g: PartGuide) => g.facts[i]![1]] as [
        number,
        (g: PartGuide) => string,
      ],
  ),
  ["about.exampleRow", (g) => g.example],
  ["about.inHeadRow", (g) => `${g.head}. ${g.headText}`],
];

/** A row's heading: a catalog key, or the fact's own name by its place. */
const rowLabel = (label: Key | number, guide: PartGuide, t: T) =>
  typeof label === "number" ? guide.facts[label]![0] : t(label);

export function AboutTable({ picked }: { picked: Part | null }) {
  const t = useT();
  const guides = Object.fromEntries(
    PARTS.map((p) => [p, partGuide(p, t)]),
  ) as Record<Part, PartGuide>;
  return (
    <div className="ab-table-wrap">
      <table className="ab-table">
        <thead>
          <tr>
            <th scope="col">
              <span className="bv-sr">{t("about.fact")}</span>
            </th>
            {PARTS.map((p) => (
              <th
                key={p}
                scope="col"
                id={`about-${p}`}
                className={`part-${p}${picked === p ? " ab-on" : ""}`}
              >
                <i className={`bv-dot part-${p}`} aria-hidden="true" />
                {partName(p, t)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, cell]) => (
            <tr key={label}>
              <th scope="row">{rowLabel(label, guides.core, t)}</th>
              {PARTS.map((p) => (
                <td key={p} className={picked === p ? "ab-on-col" : undefined}>
                  {cell(guides[p])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
