// The sign-in and consent pages speak the person's language (D78): the pick saved in the
// `sky-brain-lang` cookie, else the browser's Accept-Language, else English.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LANGUAGES } from "@sky-brain/shared/languages";
import {
  startAuthTestServer,
  type AuthTestServer,
} from "../../testing/auth-harness.ts";
import { closeTestDb, createTestDb, type Db } from "../../testing/harness.ts";
import { html as consentHtml } from "./consent.ts";
import { html as signInHtml } from "./sign-in.ts";
import { en } from "./words/en.ts";
import { esc, WORDS } from "./words/index.ts";

let db: Db;
let server: AuthTestServer;

beforeAll(async () => {
  db = await createTestDb();
  server = await startAuthTestServer({ db });
});

afterAll(async () => {
  if (server) await server.close();
  if (db) await closeTestDb(db);
});

const page = (path: string, headers: Record<string, string>) =>
  server.browser().request(path, { headers });

describe("page language", () => {
  it("pages: the cookie's pick wins over the browser's languages", async () => {
    const he = await page("/sign-in", {
      cookie: "sky-brain-lang=he",
      "accept-language": "en-US",
    });
    expect(he.text).toContain('<html lang="he" dir="rtl">');
    expect(he.text).toContain("כניסה עם Perminister");
    expect(he.headers.get("vary")).toMatch(/Cookie, Accept-Language/);

    const en = await page("/sign-in", {
      cookie: "sky-brain-lang=en",
      "accept-language": "he-IL,he;q=0.9",
    });
    expect(en.text).toContain('<html lang="en" dir="ltr">');
    expect(en.text).toContain("Sign in with Perminister");
  });

  it("pages: with no pick the browser's language decides, else English", async () => {
    const he = await page("/consent", { "accept-language": "he-IL,en;q=0.5" });
    expect(he.text).toContain('<html lang="he" dir="rtl">');
    expect(he.text).toContain('data-failed="לא הצלחנו להשלים את החיבור');

    const other = await page("/consent", {
      cookie: "sky-brain-lang=xx",
      "accept-language": "fr-FR",
    });
    expect(other.text).toContain('<html lang="en" dir="ltr">');
    expect(other.text).toContain("wants to use your sky-brain");
  });

  it("pages: both pages offer the language and theme pickers, set to the page's language", async () => {
    const he = await page("/sign-in", { cookie: "sky-brain-lang=he" });
    expect(he.text).toContain('<select id="pick-lang" aria-label="שפה">');
    expect(he.text).toMatch(/<option value="he"[^>]* selected>עברית<\/option>/);
    expect(he.text).toContain('<select id="pick-theme"');
    for (const name of ["sign-in", "consent"]) {
      const script = await server.browser().request(`/auth-pages/${name}.js`);
      // A pick is kept where the app reads it, and sent to the account after sign-in.
      expect(script.text).toContain(
        'localStorage.setItem("sky-brain-lang", code)',
      );
      expect(script.text).toContain("sky-brain-lang-unsaved");
      expect(script.text).toContain("location.reload()");
      expect(consentHtml("ar")).toContain('id="pick-lang"');
    }
  });

  it("pages: every language fills every word, escaped, with no slot left over", () => {
    for (const language of LANGUAGES) {
      for (const html of [signInHtml(language), consentHtml(language)]) {
        expect(html).not.toMatch(/\{\w+\}/);
        expect(html).not.toContain("undefined");
        expect(html.match(/<script/g)).toHaveLength(1);
      }
    }
    expect(signInHtml("ar")).toContain('<html lang="ar" dir="rtl">');
    // Every language fills the same slots as English.
    const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const language of LANGUAGES) {
      const words = WORDS[language];
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(slots(words[key]), `${language} ${key}`).toEqual(slots(en[key]));
      }
    }
    // A word holding quotes cannot break out of an attribute.
    expect(esc('a "b" <c>')).toBe("a &quot;b&quot; &lt;c&gt;");
    expect(signInHtml("en")).toContain(esc(en.trust3Text));
    // The client's name is set by the script with textContent, never in the HTML.
    expect(consentHtml("he")).toContain(
      '<span id="client-name" class="app">אפליקציה</span>',
    );
  });
});
