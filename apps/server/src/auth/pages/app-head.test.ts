import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { appHeadTags } from "./app-head.ts";
import { html as consentHtml } from "./consent.ts";
import { html as signInHtml } from "./sign-in.ts";

// Prettier wraps long tags in index.html, so compare with whitespace folded.
const fold = (html: string) => html.replace(/\s+/g, " ");
const web = (path: string) =>
  fileURLToPath(new URL(`../../../../web/${path}`, import.meta.url));

describe("home screen app (D51)", () => {
  it("app: the sign-in, consent and app pages carry the same home screen tags", () => {
    const index = fold(readFileSync(web("index.html"), "utf8"));
    for (const tag of appHeadTags) {
      expect(signInHtml("en")).toContain(tag);
      expect(consentHtml("he")).toContain(tag);
      expect(index).toContain(fold(tag));
    }
  });

  it("app: every icon and launch screen the tags and manifest name exists", () => {
    const manifest = JSON.parse(
      readFileSync(web("public/manifest.webmanifest"), "utf8"),
    ) as { start_url: string; display: string; icons: { src: string }[] };
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    const hrefs = appHeadTags
      .map((tag) => /href="([^"]+)"/.exec(tag)?.[1])
      .filter((href): href is string => href !== undefined);
    for (const src of [...hrefs, ...manifest.icons.map((i) => i.src)]) {
      expect(existsSync(web(`public${src}`)), src).toBe(true);
    }
  });
});
