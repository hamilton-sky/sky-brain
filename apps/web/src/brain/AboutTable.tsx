// The About page's parts as one table: a column per part and a row per fact, so the four parts can
// be compared side by side (the other view is a card per part).
import { PART_NAMES, PARTS, type Part } from "./brainData.ts";
import { PART_GUIDE } from "./brainGuide.ts";

const ROWS: [string, (p: Part) => string][] = [
  ["Kind", (p) => PART_GUIDE[p].kind],
  ["What it holds", (p) => PART_GUIDE[p].say],
  ...[0, 1, 2].map(
    (i) =>
      [
        PART_GUIDE.core.facts[i]![0],
        (p: Part) => PART_GUIDE[p].facts[i]![1],
      ] as [string, (p: Part) => string],
  ),
  ["Example", (p) => PART_GUIDE[p].example],
  ["In your head", (p) => `${PART_GUIDE[p].head}. ${PART_GUIDE[p].headText}`],
];

export function AboutTable({ picked }: { picked: Part | null }) {
  return (
    <div className="ab-table-wrap">
      <table className="ab-table">
        <thead>
          <tr>
            <th scope="col">
              <span className="bv-sr">Fact</span>
            </th>
            {PARTS.map((p) => (
              <th
                key={p}
                scope="col"
                id={`about-${p}`}
                className={`part-${p}${picked === p ? " ab-on" : ""}`}
              >
                <i className={`bv-dot part-${p}`} aria-hidden="true" />
                {PART_NAMES[p]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, cell]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {PARTS.map((p) => (
                <td key={p} className={picked === p ? "ab-on-col" : undefined}>
                  {cell(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
