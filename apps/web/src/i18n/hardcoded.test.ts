// Interface words come from the catalog (D78): a .tsx file may not put words straight into the
// page. Flagged: JSX text, and string literals shown as JSX children or in attributes people read
// (labels, titles, placeholders, descriptions). Words inside t("…") keys, class names and data
// are fine. A literal with no letters (an arrow, a dot) is fine.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = new URL("..", import.meta.url).pathname;

/** Attributes whose text a person reads or hears. */
const READ_ATTRS = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-valuetext",
  "alt",
  "title",
  "label",
  "placeholder",
  "description",
  "confirmLabel",
  "cancelLabel",
  "hint",
  "emptyText",
]);

/** Names that read the same in every language, and the two halves of the wordmark. */
const ALLOWED = new Set(["sky-brain", "MCP", "Claude", "sky", "brain"]);

const LETTERS = /\p{L}{2,}/u;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return files(path);
    return d.name.endsWith(".tsx") && !d.name.includes(".test.") ? [path] : [];
  });
}

/** Literals an expression shows as-is: itself, or a branch of ?:, ||, ?? or &&. */
function shown(e: ts.Expression): ts.StringLiteralLike[] {
  if (ts.isStringLiteralLike(e)) return [e];
  if (ts.isParenthesizedExpression(e)) return shown(e.expression);
  if (ts.isConditionalExpression(e))
    return [...shown(e.whenTrue), ...shown(e.whenFalse)];
  if (ts.isBinaryExpression(e)) {
    const op = e.operatorToken.kind;
    if (
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.AmpersandAmpersandToken
    )
      return [...shown(e.left), ...shown(e.right)];
  }
  if (ts.isTemplateExpression(e)) {
    const parts = [e.head.text, ...e.templateSpans.map((s) => s.literal.text)];
    return LETTERS.test(parts.join(" "))
      ? [ts.factory.createStringLiteral(parts.join("…"))]
      : [];
  }
  return [];
}

function words(text: string): boolean {
  const t = text.trim();
  return t !== "" && !ALLOWED.has(t) && LETTERS.test(t);
}

function scan(path: string): string[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: string[] = [];
  const at = (node: ts.Node, text: string) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    found.push(
      `${relative(SRC, path)}:${line + 1} ${JSON.stringify(text.trim())}`,
    );
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && words(node.text)) at(node, node.text);
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      for (const lit of shown(node.expression))
        if (words(lit.text)) at(node, lit.text);
    }
    if (
      ts.isJsxAttribute(node) &&
      READ_ATTRS.has(node.name.getText(source)) &&
      node.initializer
    ) {
      const init = node.initializer;
      const lits = ts.isStringLiteral(init)
        ? [init]
        : ts.isJsxExpression(init) && init.expression
          ? shown(init.expression)
          : [];
      for (const lit of lits) if (words(lit.text)) at(node, lit.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("interface words", () => {
  it("come from the catalog, not from literals in .tsx files", () => {
    expect(files(SRC).flatMap(scan)).toEqual([]);
  });
});
