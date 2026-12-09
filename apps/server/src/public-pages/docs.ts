// The public docs at /docs (D81): what sky-brain is, how to connect Claude and other MCP
// clients, what its tools do and what agents may not do. The connector directory links here.
// The tool list mirrors apps/server/src/mcp; a test checks every registered tool is named.
import { layout, type PageContext, SUPPORT_URL } from "./layout.ts";

/** The MCP tools by what they touch, as the docs page lists them. */
export const TOOL_GROUPS: ReadonlyArray<{
  name: string;
  reads: readonly string[];
  writes: readonly string[];
}> = [
  {
    name: "Start here",
    reads: ["whoami", "book", "context", "role"],
    writes: [],
  },
  {
    name: "Memory",
    reads: ["search", "get", "list_memories"],
    writes: ["capture", "comment"],
  },
  {
    name: "Board",
    reads: ["list_projects", "list_goals", "get_goal", "next_task"],
    writes: [
      "create_project",
      "rename_project",
      "propose_goal",
      "add_tasks",
      "attach_document",
      "claim_task",
      "renew_task",
      "release_task",
      "report_task",
    ],
  },
  {
    name: "Approvals",
    reads: ["approval_status", "list_approvals"],
    writes: ["request_approval", "ack_approval_notice"],
  },
  {
    name: "Keepers",
    reads: [],
    writes: ["keeper_heartbeat"],
  },
];

const codes = (names: readonly string[]) =>
  names.length === 0 ? "—" : names.map((n) => `<code>${n}</code>`).join(" ");

export function docsHtml({ origin }: PageContext): string {
  const mcp = `${origin}/mcp`;
  const rows = TOOL_GROUPS.map(
    (g) =>
      `        <tr><td>${g.name}</td><td>${codes(g.reads)}</td><td>${codes(g.writes)}</td></tr>`,
  ).join("\n");
  return layout(
    "Docs",
    `    <p class="eyebrow">Docs</p>
    <h1>Connect Claude to your sky-brain</h1>
    <p>sky-brain is a personal brain for you and your AI apps: a <b>Self-memory</b> of what is
    true about you, an <b>Inbox</b> where new things land, a <b>Long-term memory</b> you keep, and
    a <b>Board</b> of goals and tasks. Claude reads it to know your context, and writes to it as it
    works. You stay in charge: what an app writes is a proposal until you approve it.</p>

    <h2>Before you connect</h2>
    <ol>
      <li>Open <a href="${origin}">${origin}</a> and sign in with Perminister (free; any verified
      email gets its own private brain).</li>
      <li>Optional: on <b>Agents</b>, add a role such as Product owner to sign an app's writes with.</li>
    </ol>

    <h2>Connect</h2>
    <p>The MCP server URL is:</p>
    <pre><code>${mcp}</code></pre>

    <h3>Claude (web, desktop and phone)</h3>
    <ol>
      <li>Settings → Connectors → Add custom connector.</li>
      <li>Paste <code>${mcp}</code>. Leave the client ID and secret empty.</li>
      <li>Connect, sign in with Perminister, pick the brain to share and press Allow.</li>
      <li>In a chat, ask Claude: “Call whoami on sky-brain.” It answers with your email and brain.</li>
    </ol>

    <h3>Claude Code</h3>
    <pre><code>claude mcp add --transport http sky-brain ${mcp}</code></pre>
    <p>Then run <code>/mcp</code>, pick sky-brain and sign in.</p>

    <h3>Codex and other MCP clients</h3>
    <pre><code>codex mcp add sky-brain --url ${mcp}</code></pre>
    <p>sky-brain supports OAuth 2.1 with Client ID Metadata Documents and Dynamic Client
    Registration, so a client registers itself; you only sign in and approve.</p>

    <h2>Try it</h2>
    <ul>
      <li>“Remember that I prefer short answers in Hebrew.” → <code>capture</code> puts it in your
      Inbox; you keep it from the app.</li>
      <li>“What do I know about the Q1 plan?” → <code>context</code> and <code>search</code>.</li>
      <li>“Plan the website launch as a goal with tasks.” → <code>propose_goal</code> and
      <code>add_tasks</code>; you approve the goal before any task runs.</li>
      <li>“Do the next task on my Sky brain project.” → <code>next_task</code>,
      <code>claim_task</code>, <code>report_task</code>.</li>
    </ul>

    <h2>Tools</h2>
    <p>Every tool is marked read-only or write, so Claude can run reads without asking and asks
    before writes.</p>
    <table>
      <thead><tr><th>Area</th><th>Read</th><th>Write</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table>

    <h2>What apps can and cannot do</h2>
    <ul>
      <li>Apps <b>propose</b>: a capture lands in the Inbox as proposed, a goal starts as a draft.</li>
      <li>Only you <b>approve, reject, delete</b>, write rules, change Self-memory or share. An app
      asks with <code>request_approval</code>, which gives you a link to decide on the sky-brain page.</li>
      <li>sky-brain sends data, never commands: no tool starts or steers anything on your computer.</li>
      <li>Each app's writes are signed with its name (and role), so you can see who wrote what.</li>
      <li>Text is checked for secrets before it is saved. Please don't store passwords or keys.</li>
    </ul>

    <h2>Disconnect</h2>
    <p>Remove the connector in Claude's Settings → Connectors. Your brain stays on sky-brain.</p>

    <h2>Help</h2>
    <p>Questions and problems: <a href="${SUPPORT_URL}">${SUPPORT_URL}</a>. How we handle your
    data: <a href="/privacy">privacy policy</a>.</p>`,
  );
}
