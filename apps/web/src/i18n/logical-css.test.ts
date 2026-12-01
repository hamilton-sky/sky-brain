// Right to left works because the styles never name a side (D78): margins, paddings, borders,
// insets and alignment use logical properties (inline-start, inline-end), so <html dir="rtl">
// mirrors the page. A rule that must stay physical says so with a /* physical */ comment.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = new URL("..", import.meta.url).pathname;

const PHYSICAL_CSS =
  /(^|[;{\s])((margin|padding|border)-(left|right)|left|right)\s*:|border-(top|bottom)-(left|right)-radius|(text-align|float|clear)\s*:\s*(left|right)\b/;
const PHYSICAL_STYLE = /\b(margin|padding|border)(Left|Right)\s*:/;

function files(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return files(path, ext);
    return d.name.endsWith(ext) ? [path] : [];
  });
}

function physical(path: string, pattern: RegExp): string[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .flatMap((line, i) =>
      pattern.test(line) && !line.includes("/* physical */")
        ? [`${relative(SRC, path)}:${i + 1} ${line.trim()}`]
        : [],
    );
}

describe("styles", () => {
  it("name no side in CSS, so right to left mirrors them", () => {
    expect(
      files(SRC, ".css").flatMap((f) => physical(f, PHYSICAL_CSS)),
    ).toEqual([]);
  });

  it("name no side in inline styles either", () => {
    expect(
      files(SRC, ".tsx").flatMap((f) => physical(f, PHYSICAL_STYLE)),
    ).toEqual([]);
  });
});
