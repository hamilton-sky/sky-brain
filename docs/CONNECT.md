# Connect to sky-brain

How to set up sign-in for the production deploy at `https://www.sky-ai-brain.com`, and how
each client connects to its MCP endpoint, `https://www.sky-ai-brain.com/mcp`.

Hosting is Vercel + Nanogres (`docs/DECISIONS.md` D16). People sign in with Perminister.
Anyone Perminister has given access to the `sky-brain` product gets in; everyone else sees
"No access". Each person gets their own workspace at first sign-in.

## 1. Register the Perminister app client

1. In Perminister, open the `hamilton-sky` organization
   (`e3541747-bfab-4fd0-b900-809aa29a099c`), product `sky-brain`, App clients.
2. Create the production client with app origin `https://www.sky-ai-brain.com` and
   self-registration off. The callback path is fixed at `/auth/perminister/callback`, so
   Perminister sends people back to `https://www.sky-ai-brain.com/auth/perminister/callback`.
3. Copy the client's id and secret straight into Vercel (section 2). Perminister hands them
   out already named `PERMINISTER_APP_CLIENT_ID` and `PERMINISTER_APP_CLIENT_SECRET`, and shows the
   secret once. Never paste it into the repo, a chat or a log.

To let someone in, give them access to the `sky-brain` product in Perminister. A sky-brain
invitation appears after sign-in. The recipient can accept it to open the shared brain, or continue with their own brain.
Choose the intended brain during MCP authorization. Reconnect to choose a different brain.

## 2. Set the Vercel environment variables

Set these in Vercel → Project → Settings → Environment Variables, Production scope, by hand.
They are never committed.

| Variable                        | Value                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `PUBLIC_URL`                    | `https://www.sky-ai-brain.com`                                                |
| `BETTER_AUTH_SECRET`            | a new random value of at least 32 characters (`openssl rand -base64 32`)      |
| `DATABASE_URL`                  | Nanogres app role, PgBouncer port 6432 (already set by D16)                   |
| `MIGRATION_DATABASE_URL`        | Nanogres migrate role, port 6433 (already set by D16); used only by the build |
| `MIGRATION_DATABASE_ROLE`       | the owner role from the migrate role's Nanogres snippet (already set by D16)  |
| `PERMINISTER_BASE_URL`          | Perminister's base URL: `https://`, no path, no trailing slash                |
| `PERMINISTER_APP_CLIENT_ID`     | the production app client's id (section 1)                                    |
| `PERMINISTER_APP_CLIENT_SECRET` | the production app client's secret (section 1; shown once by Perminister)     |
| `RESEND_API_KEY`                | Resend API key for sending workspace invitations                              |
| `INVITE_FROM_EMAIL`             | sender address on a domain verified in Resend                                 |

Perminister hands out the client's id and secret under these two names. The older
`PERMINISTER_CLIENT_ID` / `PERMINISTER_CLIENT_SECRET` still work as a fallback; when both are set,
the `PERMINISTER_APP_` names win.

`PUBLIC_URL` and `PERMINISTER_BASE_URL` must be `https://` origins with no path or trailing
slash. In production the server refuses to start without any of the five auth variables, and
the error names the first one that is missing or wrong.

Without both Resend values, owners can still create invitations, but no email is sent. The Team
page shows that status and lets an owner retry after email is configured. The invitation email
links to sign-in; the invited person must use the same verified email address.

Then redeploy, and check:

- `https://www.sky-ai-brain.com/healthz` answers 200.
- `https://www.sky-ai-brain.com/.well-known/oauth-protected-resource/mcp` shows `resource`
  `https://www.sky-ai-brain.com/mcp`. The bare `/.well-known/oauth-protected-resource` answers
  the same.

Preview deployments share the settings, but sign-in works only on the production URL: the
Perminister client and `PUBLIC_URL` both name it.

## 3. Connect the clients

The public version of this section, for people and the Claude connector directory, is
`https://www.sky-ai-brain.com/docs`; the privacy policy is `/privacy` (D81).

### claude.ai

1. Settings → Connectors → Add custom connector.
2. URL `https://www.sky-ai-brain.com/mcp`. Leave the client ID and secret empty.
3. Connect, sign in with Perminister, then Allow on the consent page.
4. In a chat, ask Claude to call `whoami`. It answers with your email and workspaces.
5. Optional: on https://www.sky-ai-brain.com open **Agents**, add a role (say Product owner) and
   pick it next to Claude. From the next call on, everything this app writes is signed with that
   role, and `whoami` shows it.

The Claude phone app shows the same connector.

### Claude Code

```sh
claude mcp add --transport http sky-brain https://www.sky-ai-brain.com/mcp
```

Then run `/mcp` inside Claude Code, pick sky-brain and sign in.

Cloud sessions: add `www.sky-ai-brain.com` to the environment's allowed domains first.

### Codex CLI

Try the same URL, `https://www.sky-ai-brain.com/mcp`. Sky-brain supports both CIMD and Dynamic
Client Registration (DCR), so the client can register itself and the person only signs in and
approves consent.

### Muse

Add sky-brain as a custom connector with URL `https://www.sky-ai-brain.com/mcp`. Muse registers
itself through DCR; do not paste a client ID by hand. Sign in with Perminister, approve consent,
then ask Muse to call `whoami`. Its agent shows as `mcp/<the host Muse returns to>` (D50), whatever
name it gave itself.

## First handoff from Claude to Codex

Use a workspace both clients can access. Start with an in-scope Board project and a real
source URL you can share. The example uses the seeded-codegen project and a locale-ordering
decision. Use its actual decision and source when testing with project data.

| Step | Next action | Expected evidence |
| --- | --- | --- |
| Connect | Connect Claude Code and Codex using the MCP URL in section 3. In Codex CLI, add it with `codex mcp add sky-brain --url https://www.sky-ai-brain.com/mcp` and complete OAuth. Ask both clients to call `whoami`. | Both see the same workspace and their agent identities differ. |
| Capture in Claude | Ask Claude to use `capture` with kind `decision`, a descriptive title, the decision and reason in the body, a concise summary and the supporting URL in `refs`. Ask it to capture a conflicting decision under the same topic with a draft source. | Each capture has its own entry ID and proposed trust. |
| Request review | Ask Claude to use `request_approval` for the intended decision and give you the returned link. | The request is pending and the link opens the review in Sky Brain. |
| Review in the app | Open the link, expand **Proposal details**, check the rationale against the source and approve the intended decision. Leave the conflicting capture pending. | The intended decision shows approved and the conflicting capture remains proposed. |
| Prepare the task | In Claude, use `list_projects` to find the project, then `propose_goal` and `add_tasks` to create a related task. Put the same distinctive terms as the decision title in the task title and body. Approve the goal in the app. | The task is ready in the Board. |
| Receive in a fresh Codex session | Provide the project and task topic. Ask Codex to use `next_task` and `claim_task`, read the returned context, look up the topic with `context` if needed, then use `get` with the approved entry ID. | The task is in progress. Codex states the approved decision and reason, cites the supporting URL from `refs` and identifies the competing proposal as unverified. |

A local integration fixture exercises OAuth registrations, the public MCP tools and the same
human approval endpoint as the web app. Run it with
`pnpm --filter @sky-brain/server exec vitest run src/mcp/trusted-handoff.test.ts`.
For live verification, the release owner records the release revision, date, both actual client
versions and whether Codex followed and cited the decision. The first-time tester repeats the guide
without coaching once both clients are signed in. Live handoff and first-tester evidence are pending.
See the [trial plan](MEASURE-STEP2.md) for the observed ordinary-notes baseline.

## Receiving an approval decision

After you review an approval link, the requesting agent receives an `approval_notices` text
block on its next successful tool call in the same app, role and identity. It can keep working
while you review. A new session with the same connection can receive the notice too.

The notice gives the request ID and its overall status. Use `approval_status { id }` for the
individual outcomes. Once the agent has seen the decision, it calls
`ack_approval_notice { request_id }` in the original role and identity. Until then, the notice
can appear again. If the app can sign with several roles, an ordinary read can pass
`notice_role` to receive that role's notices without changing the read itself.

## Local development

The existing local client `10e163a2-1cfe-408d-a6f5-968aa7f46923` has origin
`http://localhost`, which accepts callbacks from any localhost port. Leave `PUBLIC_URL` unset:
it defaults to `http://localhost:<PORT>` (port 3000 by default).

Put the three Perminister settings in a `.env` file at the repo root (git ignores it):

```sh
# Fill in the base URL (https://, no trailing slash) and the local client's secret.
PERMINISTER_BASE_URL=
PERMINISTER_APP_CLIENT_ID=10e163a2-1cfe-408d-a6f5-968aa7f46923
PERMINISTER_APP_CLIENT_SECRET=
```

The server does not read `.env` itself, so export it into the shell that runs `pnpm dev`:

```sh
set -a; . ./.env; set +a
pnpm dev
```

Without all three settings the server still starts, but there is no Perminister sign-in.

## Troubleshooting

- `curl -i -X POST https://www.sky-ai-brain.com/mcp` must answer `401` with a header
  `www-authenticate: Bearer resource_metadata="https://www.sky-ai-brain.com/.well-known/oauth-protected-resource/mcp"`.
- "No access" after sign-in: Perminister signed the person in but has not given them access to
  the `sky-brain` product, or their account has no email. Give them access in Perminister and
  have them sign in again.
- A function that will not start names the missing or wrong setting in Vercel's logs, for
  example `PERMINISTER_APP_CLIENT_ID (or the older PERMINISTER_CLIENT_ID) must be set when NODE_ENV is production; refusing to start`.

## Verified

- claude.ai whoami: returned s…@gmail.com on 2026-11-11
  The address is masked on purpose, at shammai's choice (the repo is public).
- Claude phone app: whoami returned the same masked address and one owner workspace on 2026-11-11 (after production moved to `main`)
- Claude Code CLI: not yet tested
- Perminister account without `sky-brain` access: not yet tested
- Cold-start timing of the first discovery and token calls: not yet tested
- Steps that differed from this doc: the first claude.ai connect failed with "Couldn't register
  with sky-brain's sign-in service" because an older build was still serving production (the
  `/.well-known` paths returned the web page); a production redeploy from the new branch fixed it.
  The connector also asks for a Name (`sky-brain`).
- Codex CLI and DCR: not yet tested
- Muse DCR: not yet tested in production; D49 turns DCR on so Muse does not ask the person
  for a client ID.
- The untested lines above are owned by shammai (they need his accounts and devices); record each
  result here and the final T0 outcome as a new decision in `docs/DECISIONS.md` (D19).
- Deploy checks, 2026-11-11, run by shammai from his own machine after commit 439db5f of
  `claude/login-mcp` was deployed to production (the /mcp and metadata code is unchanged since):
  `curl -sS -o /dev/null -w 'status %{http_code}' -X POST https://sky-brain.vercel.app/mcp`
  printed `status 401`, and
  `curl -fsS https://sky-brain.vercel.app/.well-known/oauth-protected-resource/mcp` returned
  `"resource":"https://sky-brain.vercel.app/mcp"` with authorization server
  `https://sky-brain.vercel.app/api/auth` and scopes `brain:read`, `brain:write`.
- Vercel's production branch was `claude/login-mcp` for these tests; it is back on `main`
  (2026-11-11), as `docs/PLAN.md` § 12 says.
