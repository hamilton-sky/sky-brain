import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { user } from "@sky-brain/db/schema";
import * as h from "./harness.ts";

const browser =
  process.env.CHROME_BIN ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "google-chrome");
const execute = promisify(execFile);
const owner = { kind: "human", user_id: "review-owner" } as const;

export async function seedReviewQueue(
  db: h.Db,
  api: h.TestServer,
  advanceClock?: () => void,
) {
  const reviewer = api.as(owner);
  await db.insert(user).values({
    id: owner.user_id,
    name: "Review owner",
    email: "review-owner@example.test",
  });
  const workspace = await h.seedWorkspace(db, {
    name: "Export review",
    members: [{ userId: owner.user_id, role: "owner" }],
  });
  const baseline = await h.seedEntry(db, {
    workspaceId: workspace.id,
    kind: "decision",
    title: "Export compatibility",
    body: "Keep CSV for public exports.\nUse UTF-8 for public exports.",
  });
  const proposer = (agent_id: string) =>
    api.as({
      kind: "agent",
      on_behalf_of: owner.user_id,
      agent_id,
    });
  const claude = proposer("mcp/claude.ai/po");
  const codex = proposer("mcp/codex/po");

  const capture = async (title: string, body: string, refs: string[] = []) => {
    const result = await claude.post("/api/v1/entries", {
      workspace_id: workspace.id,
      kind: "decision",
      title,
      summary: title,
      body,
      refs,
    });
    assert.equal(result.status, 201, result.text);
    return result.body.entry.id as string;
  };
  const repeat = await capture(
    "Export samples",
    "Publish two synthetic export examples.",
  );
  const independent = await capture("Print margins", "Use 2 cm margins.");
  const alternate = await capture(
    "Archive format",
    "Use TSV for internal archives.",
    [`entry:${baseline.id}`],
  );
  const stale = await capture("Old cover page", "Use the old cover.");
  const conflict = await capture(
    "Replace public CSV",
    "Use TSV for public exports.\nUse UTF-8 for public exports.",
  );
  const item = (id: string) => ({ kind: "entry", id });
  const ask = async (
    client: h.TestClient,
    reason: string,
    items: ReturnType<typeof item>[],
  ) => {
    advanceClock?.();
    const result = await client.post("/api/v1/approvals", { items, reason });
    assert.equal(result.status, 201, result.text);
    return result.body.approval.id as string;
  };

  // The oldest proposal should be first only in the revised view.
  const against = {
    ...item(conflict),
    revises: baseline.id,
    contradicts: baseline.id,
  };
  const conflictRequest = await ask(claude, "Switch public exports to TSV", [
    against,
  ]);
  const original = await ask(claude, "Examples for the help center", [
    item(repeat),
  ]);
  const mixed = await ask(codex, "Examples follow-up and archive decision", [
    item(repeat),
    item(alternate),
  ]);
  const print = await ask(codex, "Print layout approval", [
    item(independent),
    item(stale),
  ]);
  const revise = await reviewer.post(`/api/v1/entries/${stale}/versions`, {
    body: "Use the revised cover.",
    memory_type: "semantic",
  });
  assert.equal(revise.status, 201, revise.text);
  return {
    conflict,
    conflictRequest,
    original,
    mixed,
    print,
    repeat,
    alternate,
    independent,
    stale,
  };
}

async function serve(
  api: h.TestServer,
  reviewer: h.TestClient,
  check: boolean,
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    const path = req.url ?? "/";
    const method = req.method ?? "GET";
    if (path === "/fixture-check.js" && check) {
      res.writeHead(200, { "content-type": "text/javascript" });
      return res.end(
        `const __name = (fn) => fn; (${checkBrowser.toString()})();`,
      );
    }
    if (path.startsWith("/api/")) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const result = await reviewer.request(path, {
        method,
        ...(chunks.length
          ? {
              body: Buffer.concat(chunks),
              headers: { "content-type": "application/json" },
            }
          : {}),
      });
      res.writeHead(result.status, {
        "content-type":
          result.headers.get("content-type") ?? "application/json",
      });
      return res.end(result.text);
    }
    const result = await fetch(api.url + path);
    const type = result.headers.get("content-type") ?? "text/plain";
    res.writeHead(result.status, { "content-type": type });
    if (check && type.includes("text/html")) {
      return res.end(
        (await result.text()).replace(
          "</body>",
          '<script src="/fixture-check.js"></script></body>',
        ),
      );
    }
    return res.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(502).end();
  }
}

function checkBrowser() {
  const observe = () => {
    const groups = document.querySelectorAll<HTMLDetailsElement>(
      "details.approval-group",
    );
    const group = groups[0];
    const first = document.querySelector(".approval h2");
    if (!group || !first || document.body.dataset.fixtureReview) return;
    group.open = true;
    const cards = group.querySelectorAll(".approval");
    const print = [...document.querySelectorAll(".approval")].find(
      (card) =>
        card.querySelector("h2")?.textContent === "Print layout approval",
    );
    const conflict = document.querySelector(".approval-conflict");
    if (
      groups.length !== 1 ||
      cards.length !== 2 ||
      first.textContent !== "Switch public exports to TSV" ||
      conflict?.closest(".approval")?.querySelector("input")?.checked !==
        false ||
      print?.querySelectorAll("input:disabled").length !== 1 ||
      !document.querySelector("del")?.textContent?.includes("Keep CSV") ||
      !document.querySelector("ins")?.textContent?.includes("Use TSV")
    ) {
      document.body.dataset.fixtureReview = "incorrect";
      return;
    }
    document.body.dataset.fixtureReview = "ready";
    if (new URL(location.href).searchParams.has("submit")) {
      const checkbox = [...cards]
        .find(
          (card) =>
            card.querySelector("h2")?.textContent ===
            "Examples follow-up and archive decision",
        )
        ?.querySelector<HTMLInputElement>(".approval-check");
      const printSubmit = print?.querySelector<HTMLButtonElement>(
        ".approval-actions button",
      );
      checkbox?.click();
      const alternate = [...document.querySelectorAll(".approval")].find(
        (card) =>
          card.querySelector("h2")?.textContent ===
            "Examples follow-up and archive decision" &&
          card.textContent?.includes("Archive format"),
      );
      alternate
        ?.querySelector<HTMLButtonElement>(".approval-reject-one")
        ?.click();
      setTimeout(() => {
        alternate
          ?.querySelector<HTMLButtonElement>(".approval-actions button")
          ?.click();
        const wait = setInterval(() => {
          if (alternate?.querySelector(".approval-check")) return;
          clearInterval(wait);
          printSubmit?.click();
          document.body.dataset.fixtureReview = "sending-print";
          const finished = setInterval(() => {
            if (print?.querySelector(".approval-check")) return;
            clearInterval(finished);
            document.body.dataset.fixtureReview = "submitted";
          }, 30);
        }, 30);
      }, 30);
    }
  };
  new MutationObserver(observe).observe(document.getElementById("root")!, {
    childList: true,
    subtree: true,
  });
}

async function inspect(
  reviewer: h.TestClient,
  origin: string,
  language: string,
  submit = false,
) {
  const setting = await reviewer.patch("/api/v1/me/settings", { language });
  assert.equal(setting.status, 200, setting.text);
  const profile = await mkdtemp(
    join(resolve("node_modules"), ".handoff-review-"),
  );
  try {
    return (
      await execute(
        browser,
        [
          "--headless",
          "--disable-gpu",
          "--disable-background-networking",
          `--user-data-dir=${profile}`,
          "--dump-dom",
          "--virtual-time-budget=8000",
          `${origin}/approvals${submit ? "?submit" : ""}`,
        ],
        { timeout: 30_000, maxBuffer: 2_000_000 },
      )
    ).stdout;
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
}

async function run() {
  const dist = resolve(process.argv[2] ?? "../web/dist");
  const mode = process.argv[3];
  const db = await h.createTestDb();
  let at = Date.now();
  const api = await h.startTestServer({
    db,
    webDist: dist,
    now: () => new Date(at),
  });
  const reviewer = api.as(owner);
  const proxy = createServer(
    (req, res) => void serve(api, reviewer, mode === "check-new", req, res),
  );
  try {
    const queue = await seedReviewQueue(db, api, () => {
      at += 1000;
    });
    await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
    const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`;
    if (mode === "check-new") {
      for (const [language, label] of Object.entries({
        es: "Texto anterior",
        he: "טקסט קודם",
        ar: "النص السابق",
        ru: "Предыдущий текст",
        en: "Previous text",
      })) {
        const page = await inspect(
          reviewer,
          origin,
          language,
          language === "en",
        );
        assert.match(page, new RegExp(`<html[^>]+lang="${language}"`));
        assert.match(page, new RegExp(label));
        const result = page.match(/data-fixture-review="([^"]+)"/)?.[1];
        assert.equal(
          result,
          language === "en" ? "submitted" : "ready",
          `Review check for ${language}`,
        );
        console.log(`Browser review passed for ${language}.`);
      }
      const decisions = await Promise.all(
        [queue.mixed, queue.print].map((id) =>
          reviewer.get(`/api/v1/approvals/${id}`),
        ),
      );
      assert.deepEqual(
        decisions.map((result) =>
          result.body.approval.items.map(
            ({ id, outcome }: { id: string; outcome: string }) => [id, outcome],
          ),
        ),
        [
          [
            [queue.repeat, "skipped"],
            [queue.alternate, "rejected"],
          ],
          [
            [queue.independent, "approved"],
            [queue.stale, "skipped"],
          ],
        ],
      );
      console.log("Mixed choices and stale-item outcomes passed.");
    } else if (mode === "check-old") {
      const page = await inspect(reviewer, origin, "en");
      assert.match(page, /Examples for the help center/);
      assert.match(page, /Switch public exports to TSV/);
      assert.match(page, /Archive format/);
      assert.match(page, /Print layout approval/);
      assert.doesNotMatch(page, /approval-group/);
      console.log("Baseline browser queue passed.");
    } else {
      console.log(
        `Review the queue at ${origin}/approvals. Restart for a fresh queue.`,
      );
      await new Promise<void>((done) => process.once("SIGINT", done));
    }
  } finally {
    if (proxy.listening) await h.closeServer(proxy);
    await api.close();
    await h.closeTestDb(db);
  }
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? "")) {
  await run();
}
