import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { matchesSearch, SearchTabs } from "./SearchTabs.tsx";

describe("search tabs", () => {
  it("matches case-insensitive terms across fields and folds Latin accents", () => {
    expect(matchesSearch("  review jose ", "José", undefined, "Reviewer")).toBe(
      true,
    );
    expect(matchesSearch("mcp 729dab", "mcp-client-729dab")).toBe(true);
    expect(matchesSearch("كتاب", "قائمة الكتب")).toBe(false);
    expect(matchesSearch("новый", "НОВЫЙ РОЛЬ")).toBe(true);
    expect(matchesSearch("review missing", "Reviewer")).toBe(false);
    expect(matchesSearch("  ", null)).toBe(true);
  });

  it("associates the selected tab and its panel and hides the other panel", () => {
    const html = renderToStaticMarkup(
      <SearchTabs
        tabs={[
          ["one", "One"],
          ["two", "Two"],
        ]}
        value="two"
        onChange={() => undefined}
        tabLabel="Sections"
        searchLabel="Search"
        searchable={false}
        query=""
        onQueryChange={() => undefined}
      >
        Content
      </SearchTabs>,
    );
    const selected = html.match(
      /id="([^"]+)"[^>]*role="tab" aria-selected="true" aria-controls="([^"]+)" tabindex="0"/,
    );
    expect(selected).not.toBeNull();
    expect(html).toContain(
      `id="${selected?.[2]}" role="tabpanel" aria-labelledby="${selected?.[1]}" tabindex="0"`,
    );
    expect(html).toMatch(/role="tabpanel"[^>]*hidden=""/);
    expect(html).not.toContain('type="search"');
  });
});
