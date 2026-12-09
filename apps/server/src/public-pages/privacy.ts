// The privacy policy at /privacy (D81): what sky-brain keeps, why, who else handles it, how
// long it stays and how to reach us. Keep it true to the code: a new processor, a new kind of
// data or a change to deletion updates this page in the same commit.
import { layout, type PageContext, SUPPORT_URL } from "./layout.ts";

const PRIVACY_UPDATED = "10 December 2026";

export function privacyHtml({ origin }: PageContext): string {
  return layout(
    "Privacy policy",
    `    <p class="eyebrow">Privacy</p>
    <h1>Privacy policy</h1>
    <p class="updated">Last updated ${PRIVACY_UPDATED}. Applies to ${origin}, its MCP server at
    <code>${origin}/mcp</code> and its API.</p>

    <p>sky-brain is a personal knowledge store: a memory and a task board that you and the AI
    apps you connect (such as Claude) read and write. It is run by its author as an independent
    project. This page says what it keeps about you, why, and what you can do about it.</p>

    <h2>What we collect</h2>
    <ul>
      <li><b>Your account.</b> When you sign in with Perminister, we receive your email address,
      your name (if you set one) and a Perminister account id. We keep sign-in sessions so you
      stay signed in.</li>
      <li><b>What you and your apps save.</b> Memory entries (titles, text, summaries, links),
      goals, tasks and their reports, comments, projects, identities and agent roles, and your
      approvals. This is the content of your brain; you or an app you connected wrote it.</li>
      <li><b>Connected apps.</b> When you connect an app over MCP (OAuth), we keep a record of
      the app, the access you granted and its tokens, and sign each of its writes with its name
      so you can see who wrote what.</li>
      <li><b>Devices and notifications.</b> If you turn on approval alerts, your browser's push
      subscription. If you link a device, its name and run tokens.</li>
      <li><b>Settings.</b> Language, theme and palette choices. Some are kept only in your
      browser's local storage.</li>
      <li><b>Technical logs.</b> Our host keeps short-lived request logs (time, path, status, IP
      address) to run and secure the service.</li>
    </ul>
    <p>We do not use advertising or analytics trackers, and we do not read your Claude
    conversations, chat history or files. sky-brain only sees what an app sends to its tools.</p>

    <h2>How we use it</h2>
    <ul>
      <li>To run the service: show you your brain, answer the tools your connected apps call,
      and keep each person's data separate.</li>
      <li>To make search work: the summary of an entry is turned into a numeric embedding so it
      can be found by meaning as well as by words.</li>
      <li>To send what you ask for: approval alerts, and invitation emails when you invite
      someone to a workspace.</li>
      <li>To keep it safe: every write is checked for secrets such as passwords and API keys, and
      size-capped.</li>
    </ul>
    <p>We do not sell your data, use it for advertising, or use it to train AI models.
    sky-brain itself never sends your data to an AI model, except the embedding step above.</p>

    <h2>Who else handles it</h2>
    <p>We use a few service providers to run sky-brain. Each gets only what its job needs.</p>
    <table>
      <thead><tr><th>Provider</th><th>What for</th><th>What it sees</th></tr></thead>
      <tbody>
        <tr><td>Vercel</td><td>Hosting the website, API and MCP server</td><td>Requests and request logs</td></tr>
        <tr><td>Nanogres</td><td>The Postgres database</td><td>Everything stored, as above</td></tr>
        <tr><td>Perminister</td><td>Sign-in</td><td>Your email, name and sign-in activity</td></tr>
        <tr><td>Voyage AI</td><td>Embeddings for search</td><td>Entry summaries and search text</td></tr>
        <tr><td>Resend</td><td>Invitation emails</td><td>The invitee's email and the invite</td></tr>
        <tr><td>Your browser's push service</td><td>Approval alerts, if you turn them on</td><td>The alert text</td></tr>
      </tbody>
    </table>
    <p>The AI apps you connect (for example Claude) receive what their tools read from your
    brain. Their own privacy policies cover what they do with it. Inside sky-brain, your data is
    private to you unless you share a memory or invite people into a workspace; then they see
    what you shared with them.</p>

    <h2>How long we keep it</h2>
    <ul>
      <li>Your brain's content and your account stay until you delete them or ask us to.</li>
      <li>Sign-in sessions and app tokens expire on their own; you can disconnect an app at any
      time from the app's connector settings.</li>
      <li>Host request logs are kept for a short time by Vercel under its own retention.</li>
      <li>When you ask us to delete your account, we delete your account and the content only
      you can see within 30 days. Content you shared into another person's workspace stays
      there for them.</li>
    </ul>

    <h2>Your choices and rights</h2>
    <p>You can see everything sky-brain keeps about your brain in the app. You can ask us for a
    copy of your data, to correct it, or to delete your account and data. Where data protection
    law such as the GDPR applies to you, you have these rights by law, and you can also complain
    to your data protection authority.</p>

    <h2>Security</h2>
    <p>Connections use HTTPS. Apps reach your data only with OAuth tokens you granted, sent in
    the Authorization header. Every query is limited to workspaces you belong to, and agents
    cannot approve, reject or delete anything on your behalf.</p>

    <h2>Children</h2>
    <p>sky-brain is not meant for children under 16, and we do not knowingly keep their data.</p>

    <h2>Changes</h2>
    <p>When this policy changes, we update this page and its date. The history of every change is
    public in the project's source code.</p>

    <h2>Contact</h2>
    <div class="card">
      <p>For privacy requests and questions, open an issue at
      <a href="${SUPPORT_URL}">${SUPPORT_URL}</a> (say it is a privacy request; leave personal
      details out of the issue and we will reply on how to continue privately).</p>
    </div>`,
  );
}
