import { describe, expect, it } from "vitest";
import { indexBook, searchBook } from "./bookSearch.ts";

describe("Book search", () => {
  const chapters = indexBook([
    {
      id: "contents",
      title: "Contents",
      markdown: "| Layer | Memories |\n| --- | --- |\n| Boards | Café studio |",
    },
    {
      id: "intro",
      title: "Start here",
      markdown: "# Start here\n\nThe **Board** handles `draft_goal`.",
    },
    {
      id: "board",
      title: "Layer: Board",
      markdown:
        "# Layer: Board\n\nAn article with [notes](https://example.test/hidden-target).",
    },
  ]);

  it("ranks title matches before chapters mentioning the same terms", () => {
    expect(searchBook(chapters, "board").map(({ id }) => id)).toEqual([
      "board",
      "contents",
      "intro",
    ]);
  });

  it("matches displayed paragraphs, table cells and code without exposing Markdown syntax", () => {
    expect(searchBook(chapters, "cafe studio")).toEqual([
      { id: "contents", title: "Contents", excerpt: "Boards Café studio" },
    ]);
    expect(searchBook(chapters, "board draft_goal")[0]?.excerpt).toBe(
      "The Board handles draft_goal.",
    );
    expect(searchBook(chapters, "hidden-target")).toEqual([]);
    expect(searchBook(chapters, "missing")).toEqual([]);
    expect(searchBook(chapters, " ")).toEqual([]);
  });
});
