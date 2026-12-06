import type { BookChapter } from "../api.ts";
import { parseMarkdown, type Block, type Inline } from "../docs/markdown.ts";
import { matchesSearch } from "../SearchTabs.tsx";

interface IndexedChapter {
  id: string;
  title: string;
  paragraphs: string[];
  text: string;
}

interface ChapterMatch {
  id: string;
  title: string;
  excerpt: string;
}

const EXCERPT_LIMIT = 165;
const EXCERPT_CONTEXT = 45;

function inlineText(nodes: Inline[]): string {
  return nodes
    .map((node) => ("v" in node ? node.v : inlineText(node.c)))
    .join("");
}

function blockText(block: Block): string[] {
  switch (block.t) {
    case "h":
    case "p":
    case "quote":
      return [inlineText(block.c)];
    case "code":
      return [block.v];
    case "ul":
    case "ol":
      return block.items.map(inlineText);
    case "table":
      return [block.head, ...block.rows].map((row) =>
        row.map(inlineText).join(" "),
      );
    case "hr":
      return [];
  }
}

export function indexBook(chapters: BookChapter[]): IndexedChapter[] {
  return chapters.map(({ id, title, markdown }) => {
    const paragraphs = parseMarkdown(markdown)
      .flatMap(blockText)
      .map((text) => text.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    return { id, title, paragraphs, text: paragraphs.join(" ") };
  });
}

function excerpt(chapter: IndexedChapter, query: string): string {
  const terms = query.toLocaleLowerCase().trim().split(/\s+/);
  const paragraph =
    chapter.paragraphs.find((text) => matchesSearch(query, text)) ??
    chapter.paragraphs.find((text) =>
      terms.some((term) => matchesSearch(term, text)),
    ) ??
    "";
  const lower = paragraph.toLocaleLowerCase();
  const hit =
    terms.map((term) => lower.indexOf(term)).find((index) => index >= 0) ?? 0;
  const start = Math.max(0, hit - EXCERPT_CONTEXT);
  const snippet = paragraph.slice(start, start + EXCERPT_LIMIT);
  return `${start > 0 ? "…" : ""}${snippet}${start + snippet.length < paragraph.length ? "…" : ""}`;
}

export function searchBook(
  chapters: IndexedChapter[],
  query: string,
): ChapterMatch[] {
  if (!query.trim()) return [];
  const titles: ChapterMatch[] = [];
  const contents: ChapterMatch[] = [];
  for (const chapter of chapters) {
    if (!matchesSearch(query, chapter.title, chapter.text)) continue;
    const result = {
      id: chapter.id,
      title: chapter.title,
      excerpt: excerpt(chapter, query),
    };
    (matchesSearch(query, chapter.title) ? titles : contents).push(result);
  }
  return [...titles, ...contents];
}
