import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { user } from "../../../packages/db/src/schema.ts";
import * as h from "../../../apps/server/src/testing/harness.ts";

const execute = promisify(execFile);
const root = fileURLToPath(new URL("../../../", import.meta.url));
const browser =
  process.env.CHROME_BIN ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "google-chrome");
let folder: string;
let db: h.Db;
let api: h.TestServer;
let proxy: Server;
let origin: string;
let workspaceId: string;

// Inspect the rendered page in a separate temporary Chrome profile. Treat either a single
// summary or a shared container around the repeated entries as a group.
function observeGroups() {
  function leaves(text: string) {
    return [...document.querySelectorAll("#root *")].filter(
      (element) =>
        element.childElementCount === 0 && element.textContent.trim() === text,
    );
  }
  const repeated = leaves("Export delimiter");
  const independent = leaves("Print layout")[0];
  if (!independent || !repeated.length) return;
  let group: Element | null = repeated[0]!;
  while (group && !repeated.every((entry) => group!.contains(entry)))
    group = group.parentElement;
  document.body.dataset.repeatGrouped = String(
    Boolean(group && !group.contains(independent)),
  );
}

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "trusted-review-"));
  const dist = join(folder, "web");
  await execute(
    "pnpm",
    ["--filter", "@sky-brain/web", "exec", "vite", "build", "--outDir", dist],
    { cwd: root },
  );
  const index = join(dist, "index.html");
  const html = await readFile(index, "utf8");
  await writeFile(
    index,
    html.replace(
      "</body>",
      '<script src="/review-observer.js"></script></body>',
    ),
  );
  await writeFile(
    join(dist, "review-observer.js"),
    `new MutationObserver(${observeGroups.toString()}).observe(document.getElementById('root'),{childList:true,subtree:true});`,
  );
  db = await h.createTestDb();
  await db
    .insert(user)
    .values({ id: "editor", name: "Editor", email: "editor@example.test" });
  workspaceId = (
    await h.seedWorkspace(db, {
      name: "Export team",
      members: [{ userId: "editor", role: "owner" }],
    })
  ).id;
  api = await h.startTestServer({ db, webDist: dist });
  const reviewer = api.as({ kind: "human", user_id: "editor" });
  // The browser visits the app with the same signed-in human as the fixture API calls.
  proxy = createServer(async (req, res) => {
    const url = req.url ?? "/";
    try {
      if (url.startsWith("/api/")) {
        const result = await reviewer.get(url);
        res.writeHead(result.status, {
          "content-type":
            result.headers.get("content-type") ?? "application/json",
        });
        res.end(result.text);
      } else {
        const result = await fetch(api.url + url);
        res.writeHead(result.status, {
          "content-type": result.headers.get("content-type") ?? "text/plain",
        });
        res.end(Buffer.from(await result.arrayBuffer()));
      }
    } catch {
      res.writeHead(502).end();
    }
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`;
});
afterAll(async () => {
  if (proxy) {
    proxy.closeAllConnections();
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
  }
  await api?.close();
  if (db) await h.closeTestDb(db);
  if (folder) await rm(folder, { recursive: true, force: true });
});

async function page(path: string) {
  const profile = await mkdtemp(join(folder, "profile-"));
  const result = await execute(
    browser,
    [
      "--headless",
      "--disable-gpu",
      "--disable-extensions",
      "--disable-background-networking",
      `--user-data-dir=${profile}`,
      "--dump-dom",
      "--virtual-time-budget=8000",
      origin + path,
    ],
    { timeout: 30000, maxBuffer: 2000000 },
  );
  return result.stdout;
}

// Group repeated requests about the same entry version and proposed change within the reviewer’s visible scope.
// Keep the individual sources and decisions accessible.
it("the Approvals page groups repeated requests and keeps an independent proposal separate", async () => {
  const requester = api.as({
    kind: "agent",
    on_behalf_of: "editor",
    agent_id: "mcp/claude.ai",
  });
  const proposal = async (title: string) => {
    const result = await requester.post("/api/v1/entries", {
      workspace_id: workspaceId,
      kind: "decision",
      title,
      summary: title,
      body: title,
    });
    expect(result.status).toBe(201);
    return result.body.entry.id as string;
  };
  const repeated = await proposal("Export delimiter");
  const unrelated = await proposal("Print layout");
  const requests = [];
  for (const [id, reason] of [
    [repeated, "Export planning"],
    [unrelated, "Printer meeting"],
    [repeated, "Export review"],
  ]) {
    const result = await requester.post("/api/v1/approvals", {
      items: [{ kind: "entry", id }],
      reason,
    });
    expect(result.status).toBe(201);
    requests.push(result.body.approval.id);
  }
  expect(new Set(requests).size).toBe(3);
  const dom = await page("/approvals");
  expect(dom).toContain("Print layout");
  expect(dom).toContain("Export delimiter");
  expect(dom).toMatch(/data-repeat-grouped="(?:true|false)"/);
  expect(
    dom.includes('data-repeat-grouped="true"'),
    "the repeated entry is grouped independently of the print proposal",
  ).toBe(true);
});

// Move the Team page strings into the existing language catalogs.
it("the Team invitation form uses the person's selected Hebrew interface language", async () => {
  const reviewer = api.as({ kind: "human", user_id: "editor" });
  const saved = await reviewer.patch("/api/v1/me/settings", { language: "he" });
  expect(saved.status).toBe(200);
  try {
    const dom = await page("/team");
    expect(dom).toMatch(/<html[^>]+lang="he"/);
    const form = dom.match(/<form\b[\s\S]*?<\/form>/)?.[0];
    expect(form).toBeDefined();
    expect(form).toMatch(/\p{Script=Hebrew}/u);
    expect(form).not.toMatch(/Invite someone|Email address|Send invitation/i);
  } finally {
    await reviewer.patch("/api/v1/me/settings", { language: null });
  }
});
