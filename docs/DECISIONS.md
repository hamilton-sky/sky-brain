# sky-brain: decision log

Each decision records what was chosen, why, and what was rejected. To change a decision, add a
new one that supersedes it; do not rewrite the old one.

The reasoning comes from a four-lens review on 2026-11-01: a platform architect, a security
red team, a product strategist and a local-first contrarian. Code findings were checked
against `pathly-adapters`.

---

### D1. A place for context, not for execution
**Chosen:** sky-brain stores and serves knowledge. It never runs agents, holds code or sends
commands.
**Why:**
- Agents need the code, and the board doesn't.
- If the cloud could tell a laptop what to run, one breach would mean commands running on every
  connected machine. Pathly's headless agents also run with permission prompts skipped.
**Rejected:** a cloud runner; Studio on a laptop listening to a cloud spawn stream.

### D2. Our own typed store, not Notion or a memory library
**Chosen:** our own entries table with kinds, statuses, supersede and expiry.
**Why:**
- Notion's API allows about 3 requests a second, and its edit webhooks arrive about a minute
  late. It has no supersede or provenance, and agent runs cost credits.
- mem0, Zep/Graphiti and Letta are built for one agent's memory. None of them settles
  conflicts between agents.
**Rejected:** Notion as the store; mem0, Zep/Graphiti or Letta as the store; forking AFFiNE or
AppFlowy.

### D3. Knowledge moves to the cloud; run data stays in Pathly
**Chosen:**
- **sky-brain holds:** rules, decisions, claims, questions and answers, artifacts, lessons and
  notes.
- **Pathly keeps:** tasks, task claims, FSM state, events and telemetry.
**Why:**
- Task claims need one lock in one place, and gates need the code.
- Splitting by kind avoids rewriting the 43 Pathly modules that read the board: only the
  fragments and `retrieve_board_context` change.
**Rejected:**
- Moving all of Pathly's board to the cloud: weeks of rewrite, and the gates can't follow it.
- Multi-writer sync (Turso Sync, CRDTs, ElectricSQL): it can't give one task to exactly one
  worker.

### D4. TypeScript for the whole stack
**Chosen:** Node and TypeScript for the server, and React for the web.
**Why:**
- Yjs, Hocuspocus and BlockNote, needed for Layer 2, are JavaScript.
- Pathly Studio's components are React and TypeScript and can be reused.
- One language across server, web and shared types.
**Rejected:** a Python server with FastMCP. It is easier for Google OAuth, but it would split the
stack in two once live editing arrives.

### D5. Render Postgres, not SQLite on a disk
**Chosen:** Render Postgres.
**Why:**
- This is new code for several users, so the reason to keep Pathly's SQLite code does not apply.
- A disk on Render rules out zero-downtime deploys and running more than one instance, and its
  automatic snapshot is daily.
- Postgres gives full-text search now and pgvector later.
**Sources:** [Render disks](https://render.com/docs/disks),
[Render Postgres extensions](https://render.com/docs/postgresql-extensions).
**Rejected:** SQLite with Litestream on a VM (right for lifting Pathly as it is, not for a new
multi-user service); Turso; Cloudflare D1.

### D6. One origin for API, MCP, auth and web
**Chosen:** one Render web service serves everything.
**Why:** no cross-site cookies, no wide CORS, one deploy, one health check. Layer 2's websocket
route fits on the same service.

### D7. Better Auth for sign-in and the MCP OAuth server; WorkOS AuthKit as fallback
**Chosen:**
- Better Auth with Google sign-in, the `mcp()`, `cimd()` and `jwt()` plugins, and device
  authorization for CLIs.
- It is proven end to end in ticket T0 before anything is built on it.
**Why:**
- claude.ai connectors need an OAuth server with PKCE and either dynamic client registration or
  a Client ID Metadata Document.
- Google supports neither, so our server must be the OAuth server and send people on to Google
  to sign in.
- Better Auth does this, self-hosted, with CIMD and JWT tokens checked against our own keys.
**Risk:** its MCP docs are partly in beta.
**Sources:** [Claude connector auth](https://www.claude.com/docs/connectors/building/authentication),
[Better Auth MCP plugin](https://better-auth.com/docs/plugins/mcp).
**Rejected for now:** WorkOS AuthKit, which is hosted and mature but a vendor dependency. It
is the fallback if T0 fails.

### D8. Identity comes from the token only; agents get short-lived run tokens
**Chosen:**
- People get sessions.
- MCP clients get JWTs.
- Headless agents get run tokens that last at most 30 minutes, minted for a logged-in device and
  bound to a workspace, project, role and verbs.
**Why:** Pathly today trusts any local caller and takes the author from the request body. Its
run tokens have no time limit, and the spawn stream sends them in the clear. None of that
survives the internet.

### D9. Trust tiers, quarantine and fenced context are in Layer 1
**Chosen:**
- Agents write `proposed`.
- Only people write rules or approve.
- Web-sourced and instruction-like text is quarantined.
- `context` renders entries as quoted data.
**Why:**
- A shared brain is read into every agent prompt, so one poisoned entry spreads everywhere.
- Pathly today puts board text into prompts unfenced, under "do not override".

### D10. A new repo, separate from pathly-adapters
**Chosen:** `hamilton-sky/sky-brain`.
**Why:**
- sky-brain serves Claude, Codex, claude.ai and feature-flow, not only Pathly.
- It is a public service, while pathly-adapters is built around "a local caller is trusted".
- Render redeploys on every push, so sharing a repo with Studio would redeploy the brain on
  unrelated commits.
- The Pathly client changes stay in pathly-adapters.

### D11. Live co-editing with Yjs, for documents only
**Chosen:** Yjs for page content (Layer 2). Entries stay in Postgres with one authority.
**Why:**
- Automatic merging is right for text that several people edit.
- It is wrong for decisions and claims, which need one place that decides.
**Licence note:** use BlockNote's core packages (MPL-2.0). Avoid `@blocknote/xl-*`, which are
GPL-3.0 or commercial.

### D12. The name is sky-brain, for now
**Chosen:** `sky-brain`.
**Why:**
- It ties to `hamilton-sky`: "sky" fits a cloud brain, and "brain" says what it is.
- `sky-brain` and `skybrain` are free on npm and PyPI.
**Known clash:** Skypoint sells "skyBrain", an AI memory product for healthcare that works with
Claude over MCP ([skypoint.ai](https://skypoint.ai/products/skybrain)). That is fine for our
own and open-source use. Pick a distinct product name before any commercial launch.

### D13. TypeScript 6.0, and tsx runs the server in production
**Chosen:**
- TypeScript `~6.0.3`, not 7.
- The server runs from source with `tsx src/main.ts`, in production too. `pnpm build` only
  builds the web shell.
**Why:**
- typescript-eslint 8.72.1 supports `typescript >=4.8.4 <6.1.0`, and TypeScript 7 ships the
  native compiler without the classic compiler API that type-aware lint needs.
- With tsx, `packages/shared` stays TypeScript source: no build order and no export conditions
  to keep in step.
**Rejected:**
- TypeScript 7, until typescript-eslint supports it.
- Bundling the server with esbuild: workspace packages must be bundled while the others stay
  external.
- `tsc` emit with project references and a built `packages/shared`: two outputs to keep in step.
  The deploy feature can switch if cold start matters.

### D14. PGlite is the dev database when `DATABASE_URL` is unset
**Chosen:**
- `pnpm dev` opens PGlite in `apps/server/.pglite` (gitignored; `PGLITE_DATA_DIR` changes it,
  `memory://` keeps it in memory) and applies the migrations at start.
- With `DATABASE_URL` set the server uses Postgres through node-postgres; Render migrates it in
  `preDeployCommand`. With `NODE_ENV=production` and no `DATABASE_URL` the server refuses to
  start.
- Tests use an in-memory PGlite with every migration applied.
**Why:**
- `pnpm dev` must work on a fresh clone with no service to install.
- PGlite 0.5.14 is Postgres 18.6, the major `render.yaml` asks Render for, so the same
  drizzle-kit migrations, tsvector column and triggers run in dev, tests and production.
**Rejected:**
- A local Postgres (Docker) for dev: one more thing to install before `pnpm dev` works.
- Falling back to PGlite in production: a deploy without its database would silently lose data.

### D15. A dev actor header, only in development and only on 127.0.0.1
**Chosen:**
- Until the auth feature lands, `pnpm dev` takes the caller from an `X-Dev-Actor` header that
  holds the actor JSON, for example
  `{"kind":"agent","agent_id":"claude-code/builder","on_behalf_of":"u1"}`.
- It is an allow-list: honoured only when `NODE_ENV` is exactly `development` (`pnpm dev` sets
  it in `src/dev.ts`). Unset, `test`, `production` and anything else keep it off.
- While it is on, the server listens on 127.0.0.1 only, and honours the header only when the
  request's `Host` is `127.0.0.1`, `localhost` or `[::1]`; any other `Host` is 401
  `dev_actor_disabled`. The bind alone does not stop DNS rebinding: a page on another name that
  resolves to 127.0.0.1 is same-origin to the browser and could send the header.
- When it is off, a request carrying the header is refused loudly with 401
  `dev_actor_disabled`, even if it also carries a valid token. A malformed header is 401
  `invalid_dev_actor`.
- The auth feature replaces it with sessions and tokens behind the same `ActorResolver`.
**Why:**
- The core API needs a caller before real sign-in exists, and CLAUDE.md hard rule 2 rules out
  identity from a request body.
- An allow-list fails closed: a deploy that forgets `NODE_ENV` does not trust the header.
- Refusing the header instead of ignoring it makes a misconfigured client fail at once.
**Rejected:**
- Refusing the header only when `NODE_ENV=production`: an unset `NODE_ENV` would trust it.
- Ignoring the header when it is off: a client could believe it was acting as someone it was not.

### D16. Host everything on Vercel, with Postgres on Nanogres
**Chosen:**
- One Vercel project serves the whole app. The Vite build is the static output. The Express
  app is one Vercel function (`api/index.mjs`), and `vercel.json` rewrites `/healthz`,
  `/api/*`, `/mcp`, `/.well-known/*`, `/sign-in`, `/consent`, `/auth-pages/*` and `/auth/*`
  to it. Every other path falls back to `index.html`. One origin, as D6 asks.
- For the function only, the server is bundled with esbuild (`build:vercel`):
  `packages/shared` is bundled in, other packages stay external and Vercel traces them.
  `pnpm start` still runs from source with tsx (D13).
- Postgres is Zakai's Nanogres over TLS PgBouncer: `DATABASE_URL` for the app role,
  `MIGRATION_DATABASE_URL` for the migrate role, which runs `SET ROLE` to
  `MIGRATION_DATABASE_ROLE` (the database owner) before the migrations. Migrations run in the Vercel build, and only
  for production deploys.
- No Next.js: the Express server, Better Auth and MCP code stay as they are.
**Why:** shammai asked for everything on Vercel instead of Render (2026-11-09). Express runs
there unchanged, so login-mcp needs no rewrite.
**Watch:**
- The write rate limiter is in memory per instance, so on Vercel it limits per instance only.
  It needs a shared store (Postgres) before real use.
- Layer 2's websocket route (D6, D11) cannot run on Vercel functions. It needs a small
  separate service when Layer 2 starts.
- claude.ai waits at most 10 s for discovery and token calls, so cold start plus the first
  Nanogres connect must stay well under that.
**Supersedes:** Render hosting in D5 and D6 and `render.yaml`, which is removed.

### D17. One workspace per person, and Perminister sign-in
**Chosen:**
- Perminister is the only sign-in. Better Auth's `genericOAuth()` plugin holds it as the
  `perminister` provider, and the user is keyed by Perminister's `subjectId` (the `account` row),
  with account linking by email off.
- `mayEnter` (`apps/server/src/auth/access.ts`) is the whole access rule: a person may enter when
  Perminister signs them in with an email and its token exchange lists an organization for the
  product `sky-brain`. An account with no email is refused. It runs as Better Auth's
  `user.validateUserInfo`, before the user is created and on every later sign-in, so access
  taken away in Perminister refuses the next sign-in (`/sign-in?error=no_access`). shammai chose
  this on 2026-11-09: Perminister is invite-only for this product, so its invitations are the
  gate.
- Each person gets one workspace of their own, as `owner`, at their first sign-in (no `members`
  row at all). Pending sky-brain invites for their email, in any case, are accepted on every
  sign-in, so an invite to someone who already has an account works at their next sign-in. A
  sky-brain invite alone lets nobody in.
- Workspaces are walled off by membership (hard rule 4): `/api/v1` takes the caller from the
  session cookie, and every scope check joins `members`.
**Why:** Perminister already holds who may use the product, so a second list in sky-brain would
drift. One rule in one function keeps a later gate (an allowlist, a Perminister role) a
one-function change. A board per person needs no schema change.
**Rejected:**
- The `ALLOWED_EMAILS` allowlist with `BOOTSTRAP_OWNER_EMAIL`: a second list of people to keep
  in step with Perminister.
- Google sign-in: shammai replaced it with Perminister.

### D18. T0 result: claude.ai connects through Better Auth; other clients not yet tested
**Result (2026-11-11):**
- claude.ai passed. shammai added the custom connector (URL `https://sky-brain.vercel.app/mcp`,
  no client id or secret), signed in with Perminister, allowed consent, and `whoami` returned his
  email and one workspace with role `owner`.
- The deploy was branch `claude/login-mcp` at commit 0cd813d, with Vercel's production branch
  switched to it for the test. Discovery at
  `/.well-known/oauth-authorization-server/api/auth` answered with issuer
  `https://sky-brain.vercel.app/api/auth` and `client_id_metadata_document_supported: true`.
- Not yet tested: the Claude phone app, Claude Code CLI, a Perminister account without
  `sky-brain` access, cold-start timing, and Codex CLI with DCR. `docs/CONNECT.md` § Verified
  keeps the list.
**Setup tested:**
- Sign-in with Perminister through Better Auth's `genericOAuth()`, users keyed by Perminister
  `subjectId` (D17).
- Better Auth 1.7.15 with `@better-auth/mcp` and `@better-auth/cimd` 1.7.15, pinned exactly.
- Issuer `<PUBLIC_URL>/api/auth`; resource `<PUBLIC_URL>/mcp`.
- CIMD on, with the resolve-once transport (`fetchClientMetadataResource` from
  `@better-auth/cimd/node`); DCR off.
- MCP callers are agents `mcp/<client host>` acting for the token's person across their
  workspaces.
- `createMcpHandler` with its default `legacy: "stateless"`; scopes are advertised, not yet
  required.
**Chosen:** Better Auth stays (D7). No client failed, so the WorkOS AuthKit fallback is not
taken. T0's bar (claude.ai, the phone app and Claude Code all pass) is met for claude.ai only; the
other clients are still to be tried.

### D19. Better Auth stays, provisionally, until the phone app and Claude Code are tried
**Chosen (2026-11-11):** shammai keeps Better Auth (D7) for now. D18's result stands: claude.ai
passed and no client failed. The decision is provisional because T0's bar also names the Claude
phone app and Claude Code CLI, which have not been tried.
**Open, owner shammai:** the Claude phone app, Claude Code CLI, a Perminister account without
`sky-brain` access (must end at "No access"), cold-start timing of the first discovery and token
calls, and Codex CLI with DCR. Results go in `docs/CONNECT.md` § Verified; the final T0 outcome
(Better Auth kept, or the WorkOS AuthKit fallback if a client fails and cannot be fixed in two
days) is recorded as a new decision.
**Deploy check:** on 2026-11-11, after the latest push of `claude/login-mcp` was deployed,
`POST https://sky-brain.vercel.app/mcp` answered `401` and
`/.well-known/oauth-protected-resource/mcp` named resource `https://sky-brain.vercel.app/mcp`
(shammai, from his own machine).
**Why:** claude.ai works on it and no client has failed; D7's WorkOS fallback is for a client
that fails.
**Rejected:** leaving T0 open with no auth decision until every client is tried.

### D20. Goals and tasks move to sky-brain; devices pull approved work
**Chosen (2026-11-11):** the goals and task DAG of a project (tasks, dependencies, claims, file
claims, attempts) live in sky-brain, one authority per workspace. Workers pull ready tasks and
claim one with a 10-minute lease and a fencing number (`claim_seq`); a late report after the
lease ran out is refused. Only a person approves a goal, and approval pins each task's text: a
task added or changed later waits for a new approval. A device, and an MCP client, sees and
claims only tasks of goals **its own person approved**; being the goal's `assignee` is not
enough (shammai's choice, 2026-11-11, recommended option: "nothing runs on my machines that I
did not see"). Agents propose goals as drafts and add tasks; they never approve. Pathly's
device flow and run tokens (`sbd_`, `sbr_`) and the MCP board tools (`list_projects`,
`list_goals`, `get_goal`, `propose_goal`, `add_tasks`, `next_task`, `claim_task`, `renew_task`,
`release_task`, `report_task`) are two doors to the same routes; the MCP tools call the REST
routers in process, so every check applies to both.
**Supersedes D3** (tasks and task claims; FSM state, events and telemetry stay in Pathly) **and
narrows D1 and CLAUDE.md hard rule 1**: a device may pull and run, without confirmation at the
device, tasks from goals its own person approved in sky-brain; sky-brain still never pushes,
starts, stops or steers anything, and never contacts a machine.
**Numbering:** the cloud-task-board plan called this D19 (or D16 on its branch); login-mcp took
D16 to D19 first, so it is D20.
**Why:** shammai's ask (2026-11-01): two machines split one goal, and a crashed laptop's task
comes back by itself when its lease runs out. D3's "one lock in one place" still holds: the
place is now sky-brain's Postgres (a conditional update under a per-project advisory lock).
**Rejected:**
- Goal checkout (a machine takes a whole goal): one slow machine holds every task of it.
- Registered runners that sky-brain sends work to: that is the cloud steering a laptop, which
  D1 rules out.
- A mirror with local accept (cloud proposes, each laptop confirms): a second copy of the board
  to keep in sync, and the confirmation is the approval the person already gave in the cloud.
- Approved-or-assigned eligibility: another editor's approval would run work on your machines.

### D21. One build order for the memory: the full loop and a measure gate before search tuning
**Chosen (2026-11-15):** the build order of the memory is the nine steps on the architecture page
(`docs/vision/hub/architecture.html` § 8), now written out in `docs/vision/BUILD-PLAN.md`:

0. Benchmark.
1. Reliable memory (extend `entries`, versions, links, episodes, trust, entries API and MCP tools).
2. The full agent loop (packet on claim, evidence on report, proposed lessons, question items, Digest).
3. Measure gate (beat plain retrieval on decisions kept, or fix the loop first).
4. Hybrid search.
5. Cognitive signals, one at a time.
6. The Consolidator.
7. Growth and export.
8. Beyond code.

The memory core extends the existing `entries` table rather than adding an `items` table.
**Why:** the latest outside review (`docs/vision/REVIEW.md`) found that the loop between board and
memory is what proves the brain useful, and search tuning is wasted until it runs. shammai accepted
this order on 2026-11-15.
**Supersedes:** the 14 Nov order in BUILD-PLAN.md (hybrid search as step 3, before the loop) and
the build-order lists in VISION.md. Layers 2 to 5 in `docs/ROADMAP.md` (Pages, Views, Sharing,
Reach) wait until this sequence reaches step 8; each needs its own decision then.
**Rejected:** hybrid search before the loop. It tunes retrieval before anything shows that
retrieval is what limits the agents.

### D22. Two separate fields on a memory item: kind and trust level
**Chosen (2026-11-15):**
- **`kind`** says what sort of statement the item is: `fact`, `decision`, `hypothesis`,
  `observation` or `external`. An `observation` must carry evidence (a test, a CI run, a commit)
  and the time it held, or the Gatekeeper refuses it. `external` is anything imported or from the
  web.
- **Trust level** says how far a person has vetted it: `quarantined`, `proposed` or `approved`.
  External and instruction-like text starts `quarantined`. Everything an agent writes starts at
  `proposed`, whatever its kind.
- **Only a person raises trust**, and only a person changes an item's kind. Agents, Workers and
  Stewards (the Consolidator included) only propose. Nothing is raised automatically: not by
  repetition, not by use, not by importance, and not by a Steward's confidence. Only an approved
  item is used as ground truth in a context packet; the rest is shown as labelled information.
- What the item is about (rule, question, answer, lesson, note, artifact) stays a separate
  property. Step 1 of D21 settles the column names and maps today's `entries.kind` values onto
  this model (today's `claim` is a `hypothesis`; today's `status` carries the trust level).
**Why:** the reviews mixed two questions in one ladder: what an item is, and whether a person
checked it. Keeping them apart lets an agent record an evidence-backed observation without being
able to make it binding, and keeps hard rule 3 simple to test: no agent write path reaches
`approved`.
**Supersedes:** the single four-level ladder (external, hypothesis, observation, approved) on the
architecture page and in BUILD-PLAN.md, and the spec's "the Consolidator promotes" wording.
**Rejected:** automatic promotion by confidence or repetition; a Steward that writes approved
memory.

### D24. Sign in with Perminister uses its OpenID Connect flow

**Date:** 2026-11-23. **Decided by:** a production bug (every sign-in showed Perminister's
"Sign-in request unavailable").
**Decision:** On 2026-11-14 Perminister moved product sign-in to OpenID Connect and kept the old
request shape only for two named products. sky-brain now sends what it asks for:
- The authorize URL carries `scope=openid profile email perminister_api`, a 43-character `nonce`
  and a 43-character `state`. Better Auth 1.7.15 makes a 32-character state and no nonce for a
  provider without discovery, so an after-hook on `/sign-in/social` finishes the URL
  (`auth/perminister-oidc.ts`). The state gets an 11-character suffix derived from it, which the
  `/auth/perminister/callback` route takes off again. The nonce is an HMAC of the PKCE challenge
  under `BETTER_AUTH_SECRET`, so getToken recomputes it from the verifier; nothing is stored.
- getToken exchanges the code at `POST /oauth/token` with HTTP Basic client auth, the fixed
  callback URI and the PKCE verifier; checks the RS256 ID token (signature from
  `/.well-known/jwks.json`, issuer, audience, expiry, nonce); then reads the account and its
  organizations from `GET /api/auth/consumer/session` with the access token and client headers.
  `mayEnter` (D17) is unchanged.
**Why:** the old `POST /api/auth/consumer/token` request is refused for new products.
**Rejected:** using Better Auth's discovery mode, because its 32-character state and nonce are
still refused; an extra redirect hop of our own, because the after-hook keeps one URL.

### D25. Agent profiles: identity, scopes, skills and board triggers per agent (open)

**Date:** 2026-11-23. **Status:** proposed, waiting for shammai.
**Proposal:** add an agent profile that the person creates and binds when a token is issued
(never claimed per call). It carries an identity shown on every row the agent writes, scopes that
start from nothing and can only lower the person's rights, versioned skills served as MCP prompts
and `get_skills`, and triggers that turn board and memory events into activations an agent claims
with a lease. Full design: `docs/vision/AGENTS.md`.
**Why:** today every agent from one app is the same `mcp/<client host>` with the same rights, so a
byline like "Librarian" cannot be trusted, the Consolidator (step 6) cannot be narrowed, and
nothing wakes an agent when the board changes. Notion's Custom Agents (Nov 2026) ship these same
four pieces, which confirms the need.
**Keeps:** hard rules 1 and 3 (no pushed runs; agents never approve), D1, D20 and D22.
**Open:** build identity now, during the step 3 measurement, or wait until step 6.

### D26. Agent identity first: profiles bound per connected app (D25 part 1)

**Date:** 2026-11-23. **Decided by:** shammai ("build identity now", then "merge to main").
**Decision:** build the identity part of D25 now, during the step 3 measurement. A person creates
agent profiles and binds each app they connected (OAuth client, the token's `azp`) to one. The
server resolves the binding on every `/mcp` call and the agent id becomes
`mcp/<client host>/<slug>`, so every existing author and audit column records the role. Unbound
apps stay the Guest agent. Profiles carry no rights yet.
**Why:** the measurement can then tell which role wrote which lesson or entry, and later parts
(scopes, skills, triggers) need an identity to hang on. It changes no permission, so it does not
disturb what is measured.
**Rejected:** a profile claim inside the access token chosen on the consent page. It would need a
change to the Better Auth MCP flow that sign-in depends on (D24 broke sign-in the same day), and a
token would keep its role until it expires. A binding on the server takes effect at once and can
be undone. Limit: one role per app per person; to run two roles side by side, connect two apps
(for example claude.ai as the Product owner, Claude Code as the Doer).
**Open:** D25 parts 2 to 4 (scopes with step 6, then skills, then triggers); run tokens for
devices get a profile when Pathly's client exists.


### D27. The sign-in page is sky-brain's entry page

**Date:** 2026-11-24. **Decided by:** shammai (picked the "Constellation Night" style, then "the
landing page will be the entry page").
**Decision:** `/sign-in` is also the page that explains sky-brain. It shows a 3D star brain
coloured by memory layer, the sign-in button right under it, and the four layers as rings with
About me in the centre (Board, Inbox, Notebooks outward). Clicking a ring scrolls to that layer's
explanation, with what the matching part of a real brain does. The brain itself only lights up
on hover.
**Why:** people arriving from Claude still see the button without scrolling, and people who come
to look first see how the memory works before they sign in. Rings follow the research in
HUMAN-MEMORY.md: working memory is the active part of long-term memory (Cowan), and the self
schema sits at the centre (Conway), so the rings show how active a memory is, not a hierarchy.
**How:** still no inline script or style under `default-src 'self'`: the stylesheet is
`/auth-pages/sign-in.css`, and the brain (plain canvas, no library) is part of
`/auth-pages/sign-in.js`. Motion stops under `prefers-reduced-motion`.


### D28. One theme for the whole product, with panel-frame-ui in the web app

**Date:** 2026-11-24. **Decided by:** shammai (asked to use panel-frame-ui and one theme style,
then chose "keep light, fix it" after a design and an accessibility review).
**Decision:** the web app uses panel-frame-ui (pinned at 0.2.5): its dashboard shell, buttons,
cards, badges, fields, alerts and confirm dialog. Its `--pf-*` tokens are mapped to the sign-in
page's Constellation Night colours (`apps/web/src/theme.css`, `pages/base-style.ts`). Dark and
light both stay. The device setting picks one, and a theme picker in the app can override it.
The choice is saved as `sky-brain-theme` in localStorage, and the sign-in and consent pages read
it too. Light is a "dawn star chart": a cool sky, ink stars and brain points, and more solid
cards. The layer colours were darkened to pass 4.5:1.
**Why:** light reads better in daylight, for people with astigmatism, and for low vision, and
it respects the device setting. The old light theme looked weak because it copied the night sky,
not because light mode is wrong. One look across sign-in, consent and the app makes sky-brain
feel like one product.
**How:** no inline script anywhere. The app applies the saved theme before paint with
`/theme-init.js`, a file. The auth pages do it as the first part of their single script.
panel-frame-ui's own `getThemeBootstrapScript` is inline, so it is not used.

### D29. Open sign-up: any verified Perminister account gets its own brain

**Date:** 2026-11-24. **Decided by:** shammai ("every user can create their own brain").
**Decision:** `mayEnter` no longer asks for an organization of the `sky-brain` product. A person
may enter when Perminister signs them in with an email and the signed ID token says
`email_verified: true`. The sky-brain production app client in Perminister is set to
"Public registration", so Perminister itself hands a code to any active account with a verified
email, and still refuses an account disabled for the product. Everything else in D17 stays:
the first sign-in makes one private workspace (About me, Inbox, Notebook) owned by that person,
workspaces are walled off by membership (hard rule 4), sky-brain invites are accepted at sign-in,
and account linking by email stays off.
**Why:** sky-brain is for organizations and individuals. Asking Perminister's admin to add each
person to an organization does not scale, and a fresh workspace per person needs no sharing
rule to be safe.
**How:** `email_verified` is read from the ID token, which is signed, not from the session
answer. Perminister checks the same thing before it issues a code, so this is a second check.
Taking someone's access away is now done in Perminister by disabling the account for the
product; their session ends within 7 days (no rolling refresh).
**Supersedes:** the product-organization rule in D17.

### D30. Hats: one brain, several identities

**Date:** 2026-11-24. **Status:** design agreed by shammai (24 Nov); not built. A hat is a lens by default, a wall
optionally; no starter hats.
**Proposal:** a person keeps one brain and one About me, and defines hats (Parent, Engineer,
Friend). A hat is an optional property of a memory, About me entries can be tagged with one or
more hats, and each connected app is bound to a hat as well as a role. A hat is a lens (focus,
can be picked per chat) and, if the person wants, a wall (its own connector and token audience).
A new brain starts with no hats and gets suggestions. Under a hat, an agent sees
the shared About me plus that hat's part, reads and writes only that hat's memories and shared
ones, and captures into that hat's Inbox. Hats only narrow rights and are never a grant; "share
this hat" writes one grant per memory. Full design: `docs/vision/HATS-AND-APPROVAL.md`, Part 1.
**Why:** people live in several roles with different context (self-aspects, working
self-concept, encoding specificity). Splitting into several brains would lose what is true in
every role.
**Keeps:** one core per person, sharing per memory, D26 bindings, hard rules 3 and 5.

### D31. Approval through the connected model

**Date:** 2026-11-24. **Status:** design agreed by shammai (24 Nov); not built.
**Proposal:** an agent may ask for approval with `propose_change`; the server creates an
approval request pinned to the exact versions shown, and the person answers through a channel the
agent cannot write to: an approval link opened in their own sky-brain session (every client),
with web inbox, email and later web push to tell them it is waiting. MCP elicitation comes later
and form mode only for low-risk items, because claude.ai does not support it yet and a client hook
can answer it. Riskier changes (About me, trust, delete) need the link plus a passkey; sharing
stays web-only. The web app becomes the place for bulk approval and sharing.
Full design: `docs/vision/HATS-AND-APPROVAL.md`, Part 2.
**Why:** the person works in Claude or Codex and should rarely need to open sky-brain, without
letting a model approve itself.
**Keeps:** hard rule 3 (agents never approve; a tool argument or chat text is never an approval).
**Decided (shammai, 24 Nov):** web push is the second alert channel, after the inbox and email.

### D32. Approval requests: the first step of D31

**Date:** 2026-11-24. **Decided by:** shammai ("merge and continue" after D30 and D31).
**Decision:** build approval requests before hats and alerts. An agent calls `request_approval`
with draft goals or proposed entries and gets a link to `/a/<id>`; the person approves or rejects
on that page or on the Approvals tab. Each item is pinned to the state shown; a change makes the
request `superseded` and nothing is applied. Requests expire after 60 minutes, are decided once,
and are capped at 10 open per agent. Rejecting a request does not reject its items.
**Why:** it works in every client today (claude.ai has no elicitation), and email, web push and
hats all build on it.
**Keeps:** hard rule 3: the approve and reject routes are people only; no MCP tool approves.

### D33. Documents on goals are linked entries; PDFs wait

**Date:** 2026-11-24. **Decided by:** shammai (chose "md now, PDF later").
**Decision:** a goal can carry up to 20 documents. A document is an existing entry (markdown with
the writer's summary, versioned), linked to the goal in a new `goal_documents` table. People and
agents who may write attach one (`POST /goals/:id/documents`, MCP `attach_document`); only a
person removes one. The board shows the summaries on hover and in the goal's dialog, and opens a
document to read it, or to edit it as a new version (its page: D34).
**Why:** the person wants agents' md files on the cards, with their summaries, readable and
editable without leaving the board (as Pathly's artifacts work). Entries already carry a
writer's summary, versions, secret scanning and quarantine, so linking them adds no new trust
rule; sky-brain still never calls an LLM.
**How:** the entry must be in the goal's own workspace and readable by the caller (agents never
see or attach a held one). The web app renders markdown with its own small parser into React
elements, so no HTML from a document reaches the page; a held document shows as plain text.
**Not yet:** PDFs and other files. They need storage and a quarantine rule for text that cannot
be scanned.

### D34. A document page with a Pathly-style editor, and comments people write

**Date:** 2026-11-24. **Decided by:** shammai ("the md editor should not be a modal but a full
page like the board", with Pathly's comments, split and reorder, and formatting).
**Decision:** a document opens on its own page, `/docs/<entry id>`, not in a dialog. The page has
four views: Read (rendered), Sections (a card per heading that can be edited, moved, dragged,
duplicated, deleted, split at the cursor and merged), Source (markdown with a formatting bar:
heading sizes, bold, italic, strikethrough, code, lists, quote, link) and Split (source beside
the rendered text). Edits are a draft with undo and redo until Save writes a new version.
Comments are stored in a new `entry_comments` table: a person selects a passage (or none),
writes a note in one of five colors, and resolves, reopens or deletes it. `GET /entries/:id`
returns the comments, so the model reads them with MCP `get`.
**Why:** reading and editing long md comfortably needs the whole screen and an address to come
back to; comments are how the person tells the model what to change without rewriting it.
**Keeps:** hard rule 3 (agents read comments but never add, resolve or delete them: those routes
are people only); hard rule 4 (comments filter by the entry's workspace, and a reader of the
entry is a reader of its comments; agents never see a held entry's); hard rule 6 (secret scan and
size caps on every comment). Pathly's AI actions are left out: sky-brain never calls an LLM.

### D35. The brain book: one entry point that teaches models to use the brain

**Date:** 2026-11-24. **Status:** proposal from shammai's idea (24 Nov); not built. Revised the
same day after research (`docs/vision/BOOK-RESEARCH.md`): benchmark first, then a thin book (text in
tool descriptions, server instructions, one `book { id? }` tool); the rest waits for triggers.
**Proposal:** a model starts with `book`, a short table of contents of the brain (who you are,
five rules, chapters with one line each), and opens chapters with `book_read` or finds tools,
recipes and pages with `book_search`. Chapters: start here, layers, reading, writing, board,
approval, recipes, errors, and the person's own pages. The built-in text is generated from the
tool registry (`defineTool` with a `book` block) and chapter files in the server, so it never
drifts from the tools, and it is built per caller (role, hat, scopes). The person configures and
extends the book on a Book page (notes, recipes, glossary, order, hide per role). Models propose
pages with `propose_book_page`; a page is served only after the person approves it through an
approval request (level 2, like rules). Usage suggestions come from fixed rules over a log of
tool calls that keeps no arguments. A per-app compact mode exposes 9 tools and reaches the rest
through `look` (read-only) and `act` (writes), which call the same handlers. Skills (D25 part 3)
become a "Your job" chapter. Full design: `docs/vision/BOOK.md`; draft text: `docs/vision/book/`.
**Why:** tools alone do not teach a model how they fit together, and listing every tool in every
chat costs context. A short contents, read on demand, and worked recipes fix both.
**Keeps:** hard rules 2, 3 and 6 (the book adds no rights, agents cannot write guidance without
approval, pages are scanned), D31/D32 approvals, and no model calls inside sky-brain.

### D36. Web push alerts for approval requests

**Date:** 2026-11-24. **Decided by:** shammai (web push before email; Resend later).
**Decision:** a person turns on alerts per browser from the Approvals tab. When an agent asks for
approval, sky-brain sends a VAPID web push to each of that person's subscriptions, with generic
text and the `/a/<id>` path only. The alert's Approve button posts with the person's own session
cookie, the same request the page's button makes; the server's checks (people only, pins, expiry)
are unchanged. Push is off unless the three `VAPID_*` settings are set.
**Why:** no outside account is needed, it works on desktop and Android at once and on iPhone once
sky-brain is on the Home Screen, and the research of 24 Nov ranked it after the inbox.
**Keeps:** hard rule 3 (an alert never approves by itself; the approve route is people only) and
hard rule 5 (nothing secret in a URL; the link carries only the request id).

### D37. The brain book is organized by layer

**Date:** 2026-11-25. **Decided by:** shammai.
**Decision:** the book has one entry, `book`. Its chapters start with the brain's layers (About
me, Notebooks, Inbox, Board); each layer's chapter says what the layer is for, what is in it, how
to use it, and its APIs. Then come chapters for using the brain across layers, approval, recipes,
errors and the person's pages. Opening a layer shows its tools as text; the tool list itself stays
fixed, because clients do not reliably reload tools mid-chat. `search` gains a `layer` filter and a
new `context { q }` returns the packet for all layers together. Design: `docs/vision/BOOK.md`
section 14; draft: `docs/vision/book/`.
**Also decided (25 Nov):** model pages need level 2 approval; full mode stays the default; the usage
log keeps counts only.
**Keeps:** D35 as revised (benchmark first, then a thin book), hard rules 3 and 7.

### D38. Build the book with cross-layer context now, ship it after the measurement window

**Date:** 2026-11-25. **Decided by:** shammai.
**Decision:** the bench did not show the book beating B's descriptions on single tasks, but the
book's purpose is complex requests that pull context from several layers at once. So step 1 is
built now, together, on a branch: `context { q }` (the packet for a free question, across every
layer), a `layer` filter on `search`, the `book { id? }` tool with "Your brain now", server
instructions, and use-when and pitfalls on every tool description. It ships after the two-week
memory-loop window. The bench measures it with arms from the real server (C adds `context`, D adds
`context` and the book) on cross-layer scenarios.
**Keeps:** D35 and D37 (one `book` entry, layer-first chapters), hard rules 3, 4 and 7 (both new
tools are read-only, workspace-filtered, and the packet stays fenced). The live server shows
models nothing new until the PR merges.

### D39. Approve item by item, and keep an entry in the layer the person picks

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** an approval request is no longer all or nothing. On `/a/<id>` each item has a
checkbox (ticked by default) and its own Reject; `POST /api/v1/approvals/:id/approve` takes
`{ items: [{ id, action: approve | reject | skip, save_to? }] }`. Skipped items stay as they were;
a rejected entry becomes `rejected`, a rejected goal is cancelled. An approved entry can be kept in
another memory (About me, a Notebook, or left in its Inbox): the server approves the Inbox entry and
captures the person's own copy in the target memory, approved and human-authored, with an
`entry:<id>` ref back to the original. Entries never move (0008), so a copy is the only honest way
to change layer. The agent may suggest `save_to` when it asks; the person sees it preselected. Each
item's `outcome` and `saved_as` are stored in the request's `items` and shown to the agent. The
request is `approved` when at least one item was approved, else `rejected`. No body still means
approve all (with the suggested memories), and `/reject` still applies nothing.
**Keeps:** hard rule 3 (only the person decides; only the owner, in person, writes About me, so an
editor cannot keep something there) and the pin rule (every item the person decides is checked
against what they were shown; skipped items are not).

### D40. A brain view that splits the star brain into its layers

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** people could not see their brain's layers. The header's star brain is now the way
in: clicking it opens the same star brain big in the middle of the screen, where it splits into
its parts (About me in the middle, the Board in front, the Inbox below, the Notebooks behind and
to the left). Picking a part shows, in a right panel, the agents that work in it and what it
holds; clicking an item goes to it, and each entry layer gets its own page under `/brain/`. Also
in: names and counts on the parts, a ring where something waits for the person with a Review
button, agent-coloured sparks for agents writing now, a search per part, arcs for items linked
across layers, and keyboard, swipe and remembered-part support. Prototype:
https://claude.ai/artifact/QdWXBDHE9rh9Ry7U91QiTC.
**Keeps:** the brain view is read-only and uses existing, workspace-filtered routes (hard rule 4);
brain.js stays the one star brain for the sign-in page, the header and this view.

### D41. The sidebar's brand banner leads into the brain and its layers

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** the layers had no direct way in: only the brain view's icon and its panel. Now the
sidebar's brand banner (the star brain and "skybrain") opens the brain view when clicked, and an
arrow beside it drops the layers down under it as links: About me, Notebooks, Inbox and Board, each
with its layer's colour, the page shown now marked. The list is open by default and its state is
remembered per browser; closed, the Board goes back to the plain page list. The separate "Brain"
sidebar link is gone, since the banner does its job (it is keyboard-reachable too).
Also: a goal clicked in the brain view opens that goal on the Board (`/goals/<id>` picks its
project and opens its dialog), not just the Board page. An agent working a Board task (holding
its lease) shows as working now in the brain view, which reads again every 20 seconds; before,
only saved entries counted, so agents claiming tasks never showed.
**Keeps:** D40 (the brain view and the layer pages); nothing new on the server.

### D42. Hats, step 1: the tables (D30)

**Date:** 2026-11-26. **Decided by:** shammai (approved the board goal "Add hats as lenses").
**Decision:** migration 0013 adds `hats` (per brain, slug and name, the person's description and
colour), `memories.hat_id` (none means shared across hats; About me never takes one) and
`core_entry_hats` (which hats an About me entry is true in; none means the shared self; a trigger
refuses tags on any other layer or another brain's entry). Every entry version records
`capture_hat_id`, the hat of the agent that wrote it, taken from the actor and never from a
request body. It is provenance only and has no foreign key, because versions are append-only.
Both foreign keys to `hats` include `workspace_id`, so a hat never reaches another brain; a hat
is deleted only after its memories go back to shared.
**Not yet:** binding an app to a hat, filtering reads by it, the wall connector and the
Consolidator's suggestions (the goal's next tasks). Until the binding exists no actor carries a
hat, so nothing changes for anyone.
**Keeps:** hard rules 2, 3 and 4 (only people write hats; agents only carry the hat their binding
gives them).

### D43. Every session's real work goes on the Board

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** shammai wants each goal and its tasks, from every project and every app, to live in
sky-brain, with every agent working through it. The server instructions every MCP client gets on
connect now say: real work, more than a quick answer, goes on the Board as a goal with tasks,
claimed and reported, with lessons captured. The book gains `recipe:track-work` (chapter 8, and a
step in "start a session") with the order: find the project (ask if none fits), reuse a goal that
covers the work, else propose one with tasks and ask for approval, and keep working meanwhile.
A line in the person's claude.ai preferences (and `~/.claude/CLAUDE.md` on their computer) tells
each session to use the sky-brain connector; the server instructions carry the rest, so it works
the same in Claude, Codex or any other client.
**Keeps:** only goals the person approved run (D20); agents propose, never approve; quick answers
and small talk stay off the Board; server instructions stay at most 512 characters (BOOK.md 11).

### D44. Hats, steps 2 and 3: bind an app to a hat; reads narrow to the hat the agent wears

**Date:** 2026-11-26. **Decided by:** shammai ("when an agent pulls from the brain, it should act
as a hat, by its identity, according to the context of the session and the tasks the person asks
for", and the board goal "Add hats as lenses").
**Decision:** a person makes hats on the Agents page and can bind each connected app to one
(`hat_bindings`, migration 0014). A bound app always works under that hat (the wall): the server
puts it on the actor from the binding, never from the client, and `whoami` lists only that hat.
An unbound app's `whoami` lists every hat of the person's own brains, so the agent can pick the
hat that fits the session's context and tasks, or ask the person when it cannot tell, and pass it
as `hat` on `search`, `get`, `list_memories`, `context` and `capture` (the lens, D30). The lens is
resolved on the server against the person's own hats (unknown: 404 `no_such_hat`); a bound app
that names another hat gets 403 `hat_bound`. Under a hat, those reads return only memories that
are shared or belong to that hat, and only About me entries with no hat tags or tagged with that
hat (`memory/hat-reach.ts`, one SQL term in each read). The book's start chapter tells the agent
how to pick. People see everything, as before.
**Keeps:** a hat only narrows (D30); hard rules 2, 3 and 4 (people make and bind hats; agents
only read them).

### D45. Agents do the everyday work; the weighty actions stay with people

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** what a person may do, their agent may do too, except the actions that matter. An
agent (acting for its person, with that person's role) now creates and renames projects and
comments on entries, over REST and through the MCP tools `create_project`, `rename_project` and
`comment`. The checks are the person's: an owner or editor only (a viewer's agent gets 403),
another workspace is 404, and the audit row and the comment name the agent.
Still people only: approve, reject, cancel or release a goal or an entry; delete anything
(comments, document links); resolve or reopen a comment; set a goal's assignee; write versions
of an entry; make a memory; rules; About me; sharing; devices and push; agent profiles and
bindings; approval requests.
**Keeps:** hard rule 3 (agents never approve, reject, release or delete, nor write rules or the
workspace scope); D26 (a role grants no extra rights). Number note: D42 and D44 are hats (PRs #49, #51), D43 is #52.

### D46. The person reads the brain book in the app

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** the book (D37) was only for agents, through the MCP `book` tool. Now the sidebar has a
Book link that opens `/book`: the same chapters, a chapter list beside them, and the contents with
"Your brain now" filled from the person's own memories and boards, so the person sees exactly what
their agents are told. `GET /api/v1/book` and `/api/v1/book/:id` serve it to anyone signed in, read
through the caller's own routes (hard rule 4); run and device tokens cannot reach it. The
document renderer reads markdown tables and list items that wrap onto an indented line.
**Keeps:** one source for the text (`docs/vision/book/`, generated into `book-chapters.ts`). Number
note: D42 and D44 are hats (PRs #49, #51), D45 is agents' everyday actions (PR #53).

### D47. Hybrid search: one vector per entry, 1024 dimensions, fused with words by RRF

**Date:** 2026-11-26. **Decided by:** shammai asked for it ("the summary and vector with RRF");
the model and dimensions are proposed here and stand unless he changes them.
**Decision:** build plan step 4, without the link hops. After every write the server embeds the
entry's title, summary and questions (never the raw body) and keeps one vector per entry in a
new table, `entry_vectors` (migration 0015, `halfvec(1024)`, HNSW with cosine distance). `search`,
`context` and the packet `claim_task` returns fetch the 50 best word hits and the 50 nearest
vectors under the same read filter and fuse them with Reciprocal Rank Fusion (k = 60).
- **Model:** Voyage `voyage-4-lite` by default (multilingual, Hebrew and English; 1024 is its
  native size), or any OpenAI-compatible endpoint (`text-embedding-3-small` asked for 1024, or a
  gateway). Set with `EMBEDDINGS_PROVIDER`, `EMBEDDINGS_API_KEY`, `EMBEDDINGS_MODEL`,
  `EMBEDDINGS_URL`. No key: search stays words only, exactly as before.
- **1024, not 768:** the plan left this to step 4. 1024 is what every candidate (Voyage 4,
  OpenAI 3 with `dimensions`, bge-m3) gives natively, so switching provider needs no migration,
  only new vectors; 768 would rule out Voyage's and bge-m3's native size. At `halfvec` a vector is
  2 KB, so 100,000 entries are about 200 MB, well inside Nanogres.
- **A table of its own:** the `entries_guard` trigger gives every update of an entry a new `seq`
  and `updated_at`, so a vector stored on the entry would look like a change of it. Each vector
  records the entry version and model it was made from; an older one is stale and made again.
- **Never in the way:** query vectors are asked inline with a 4-second timeout and a failure falls
  back to words; entry vectors are made after the response (Vercel's `waitUntil`), 32 at a time,
  after captures, new versions, searches and context reads, which also picks up entries written
  by board reports and approvals.
- **One HNSW index** over all entries, not Notebooks only as the plan suggested: the read filter
  spans layers, and a partial index would not serve it. Revisit when a brain passes ~100,000.
- **A distance floor:** vectors further than 0.75 (cosine) are no match, so `not_known` can
  still say nothing matched.
**Measured** (bench/README.md): with a small local stand-in model (multilingual-e5-small, 384
dimensions, as no provider key was available to the build), hybrid lifts Recall@5 from 0.62 to
0.74, Recall@10 from 0.78 to 0.86 and MRR from 0.47 to 0.53 over word search on the same corpus.
**Keeps:** sky-brain calls no LLM; embeddings are its one model call (PLAN.md). Entry text is
sent to the embedding provider, About me included; with no key nothing leaves. Vector hits pass the
same filter as words: workspace membership (hard rule 4), About me for owners only, and agents see
only proposed and approved entries that have not faded. Hats (D44) narrow both lists the same way.
**Not yet:** chunk vectors for long bodies, link hops, a measurement with the production model.

### D48. The side panel folds to a rail of icons

**Date:** 2026-11-26. **Decided by:** shammai.
**Decision:** folding the side panel left an empty strip with no way back: panel-frame-ui's own
collapse hides every page, and a click in the gap of the brand banner still reached its toggle. Now
a button at the left of the top bar folds the panel to a rail and opens it again. The rail keeps
the star brain (opens the brain view), the layers' coloured dots and the page icons, each with
its name in a tooltip on hover or keyboard focus. The choice is remembered per browser. The
library's collapse is no longer reachable. Phones keep the drawer.
**Keeps:** D41 (the brand banner and the layers under it).

### D49. MCP clients register themselves; people only sign in and approve

**Date:** 2026-11-28. **Decided by:** shammai.
**Decision:** sky-brain keeps CIMD and turns Dynamic Client Registration (DCR) on for MCP
clients. A client that cannot present a CIMD document, such as Muse's generic connector setup,
registers itself at `/api/auth/oauth2/register` and receives a `client_id` from sky-brain. The
person is not asked to paste a client ID; they sign in with Perminister and approve consent.
Registration only creates the client record. Tokens still need a verified Perminister account
with sky-brain access, consent, the registered redirect URI and PKCE.
**Why:** the connection flow should work like other products: click Connect, sign in, approve.
D18/D19 kept DCR off while claude.ai's CIMD path was the tested route; Muse is the client that
cannot use that route in its generic setup, so DCR is now needed.
**Keeps:** CIMD for clients that publish a metadata document; D17/D18's Perminister sign-in and
Better Auth OAuth server; hats still bind server-side by person and client, never by client input.

### D50. One client identity for CIMD and DCR clients

**Date:** 2026-11-28. **Decided by:** shammai.
**Decision:** a ClientIdentityResolver (`apps/server/src/mcp/client-identity.ts`) turns a token's
`azp` into one identity (client id, method, host, agent id, display name), whether the client
registered with CIMD or DCR, and everything after it (profiles, hats, signatures on writes) uses
that identity without knowing the method.
- CIMD: the client id is the https URL of its metadata document; the agent is `mcp/<that host>`.
- DCR: the host comes from the redirect URIs the client registered, since the authorization code
  only goes there. One https host gives `mcp/<host>`. Only loopback redirects give
  `mcp/localhost/<12 hex of sha256(client id)>`, so two local tools never share an agent id.
  Several hosts, plain http to a remote host or a custom scheme give no identity, and `/mcp`
  answers 401. A disabled or unknown client gets no identity either.
- The name a client gives itself (`client_name`) is display text only, never the identity.
- Bindings (profiles, hats) stay keyed on the client id, so two apps on one host are bound apart.
**Why:** PR #59 turned DCR on, but `/mcp` only accepted https client ids, so every DCR token got
401. A DCR client may share an agent id with a CIMD client on the same host; it can only get a
token by receiving the code at that host, so the name is earned.
**Keeps:** D49 (DCR on), hard rule 2 (identity from the token and the server's own records).

### D51. sky-brain installs on a phone's Home Screen as an app

**Date:** 2026-11-28. **Decided by:** shammai ("Can I also create the entry to the sky brain app
with an icon on my phone?" - yes, a proper installable app).
**Decision:** sky-brain is an installable web app (PWA), not a native app. The manifest names it
"skybrain", opens `/` full screen (`display: standalone`) on the night sky colour, and lists PNG
icons (192, 512 and a maskable 512) drawn as a brain of stars coloured by layer, as on the
sign-in page. iPhones get a 180 px `apple-touch-icon`, the `apple-mobile-web-app-*` tags, a
see-through status bar with a night band behind the clock, and launch screens for current
iPhone sizes. The sign-in and consent pages carry the same tags (`app-head.ts`), because a
signed-out phone lands on `/sign-in` and that is the page someone adds; a test keeps them and
`apps/web/index.html` in step. Sign-in stays a same-window redirect to Perminister and back (no
pop-up, no new tab), so it finishes inside the installed app. The images come from
`tools/gen-app-icons.mjs`.
**Why:** one tap from the Home Screen, and iPhone push alerts (D36) need the app installed
anyway. A native app would need app stores and its own sign-in for no gain today.
**Keeps:** D27 (the sign-in page's look) and D36 (push alerts).

### D52. An approval link reads "already decided" for items decided elsewhere

**Date:** 2026-11-28. **Decided by:** shammai.
**Decision:** when the person decides an item somewhere else after an agent asked (the board's
own Approve, say), the approval request shows that item's outcome instead of "changed since it
was asked". When every item is decided that way, the request reads `approved` (or `rejected`)
with no `decided_at`, the page says there is nothing left to approve, and it leaves the waiting
list. An item whose text changed but is still undecided blocks the request as before.
The `request_approval` tool reply now carries `next_step`, telling the agent to send the link
right away, and book chapter 7 says the same. The track-work recipe now keeps the plan or spec in
the brain (captured and attached to the goal) and has agents claim each task before starting it
and report it when done, never all at the end.
**Why:** shammai approved a goal on the board, then opened the link and could not approve it: the
goal's pin had changed, so the page refused it as changed.
**Keeps:** D31/D39 (only a person decides; what was shown is what is applied).

### D53. Brain model: three memory types, layer × type grid, Keepers and hat Workers (open)

**Date:** 2026-11-29. **Raised by:** shammai. **Status:** proposed, not built.
**Proposal** ([vision/BRAIN-MODEL.md](vision/BRAIN-MODEL.md)): long-term memory follows Tulving
and Squire's split into episodic, semantic and procedural memory, as an optional `memory_type`
field on entry versions (beside `kind` and `topic`), not as separate tables. The brain is a grid
of layer (About me, Notebooks, Inbox, Board) × memory type, run by four processes: encoding,
consolidation, retrieval and forgetting. Retrieval stays server code; the others are owned by
agents that only propose. Agents come in two kinds: Keepers (Secretary for the Inbox, Librarian
for the Notebooks, later the Consolidator; the VISION.md Stewards renamed) work under every hat
and care for the brain; Workers (Builder, Reviewer...) belong to a hat, which picks both the brain
parts in focus and the Workers that appear. Every agent is a profile scoped to brain parts (D25,
D26). Start with three agents. First slice: the `memory_type` field, then the Secretary triaging
the Inbox through one approval request with "Save to" per item (D39).
**Open:** see the doc's open questions (who may set the type, Keepers across hats, renames,
procedural entries as skills, Hebrew labels).
**Keeps:** agents propose, people approve (hard rule 3, D31); sky-brain calls no LLM except
embeddings (BUILD-PLAN rule 5); a hat only narrows (D30); generic fixed tables.

### D54. Brain model answers: types, Keepers across hats, renames, skills per profile, debrief

**Date:** 2026-11-29. **Decided by:** shammai (answers to D53's open questions).
**Decision:** an agent sets `memory_type` on its own proposed entries and only proposes it on
approved ones. Keepers run with no hat and see every hat, proposing only. An Inbox item gets a
suggested type at capture, with the capture hat as the routing clue; the Secretary settles type
and route. An approved procedural entry tagged for a profile becomes that profile's skill; skills
do not spread to other profiles (shared learning later). Memory types show in Hebrew for Hebrew
speakers. New: when a goal is done, the Librarian debriefs it and proposes lessons (now through a
`goal-debrief` recipe run by the agent that reported the last task; later through the
`goal.finished` trigger). Recommended UI: a Focus mode in the brain view (BRAIN-MODEL.md part 8).
**Built now:** the renames. The Agents page shows Keeper (stored value stays `steward`) and the
templates are Builder (was Doer) and Secretary; the board's columns read To do and In progress,
and task states read "to do" and "in progress".
**Keeps:** D53; hard rule 1 (sky-brain never starts a run).

### D55. Self-memory, a Coach Keeper for debriefs and agent improvement, panel tabs

**Date:** 2026-11-29. **Decided by:** shammai (feedback on the D54 mock).
**Decision:** "About me" is shown as Self-memory and "Notebooks" as Long-term memory; stored names
stay. The Librarian only sorts long-term memory; the debrief from D54 moves to a new Keeper, the
Coach, which also improves every agent's instructions: weekly it proposes *old line, new line,
evidence* changes, never edits them itself, and proposes a rollback when the agent's next five
tasks get worse. Recommended Consolidator instructions are in BRAIN-MODEL.md part 9. The agent
proposes the hat and role for a session and the person can ask any model to switch (extends
D44); bound apps stay fixed and a role adds no rights (D26). The brain view panel gets tabs: part,
Agents, picked agent.
**Open:** deep research on agent self-improvement before the Coach is built.
**Keeps:** D54 except who debriefs; hard rule 3 (agents propose, people approve).

### D58. Task file locks are per branch

**Date:** 2026-11-29. **Decided by:** shammai ("do two of them, go", after two threads on
separate PRs hit `files_busy`).
**Decision:** `claim_task` takes an optional `branch` (a git branch name), stored as the holder's
branch (`tasks.holder_branch`). Overlapping files return 409 `files_busy` only when the running
task and the new claim are on the same branch, or when either claim named no branch (the old
rule, so clients that send nothing keep today's safety). Work on different branches is merged
by git, not held apart by the board. The book and the tool descriptions ask agents to pass their
branch and to list exact files, not whole folders, since a folder locks every file under it.
**Keeps:** the overlap rule itself (equal path or folder of it; null or [] overlaps everything)
and the per-project advisory lock.

### D56. The memory type is built: `memory_type`, skills by `for_agent`, new display names

**Date:** 2026-11-29. **Decided by:** shammai asked to build the brain model (D53 to D55); the
details below were settled while building ([vision/BRAIN-MODEL-BUILD.md](vision/BRAIN-MODEL-BUILD.md)).
**Decision:** `entries` and `entry_versions` gain `memory_type` (episodic, semantic, procedural,
nullable) and `for_agent` (a profile slug, only on procedural entries), both versioned. Agents set
them on their own capture or lessons; lessons default to procedural. A person changes them as a
new version from the type chip; a change of only the type keeps the entry's trust. `search` and
`context` filter by `type`. The packet starts with "How you work here": the caller's own approved
skills first, then untagged procedural entries, never another profile's. The app shows "About
me" as Self-memory and "Notebooks" as Long-term memory, in the web, the sign-in page, the book
and the tool descriptions; stored names and arguments stay. Type labels are Hebrew when the
browser's language is Hebrew.
**Keeps:** D22 (kind and trust), D54 (skills per profile), hard rules 3 and 7.

### D57. Keepers and Workers are built: templates, hat Workers, the menu, `role`, typed approvals

**Date:** 2026-11-29. **Decided by:** shammai asked to build the brain model; details settled
while building ([vision/BRAIN-MODEL-BUILD.md](vision/BRAIN-MODEL-BUILD.md)).
**Decision:** agent profiles gain `template` and a Worker's `hat_id` (a Keeper never has one).
Seven built-in templates carry numbered instructions: Secretary, Librarian, Coach, Consolidator
(Keepers) and Builder, Reviewer, Product owner (Workers). An agent's instructions are its
template's lines plus its skills (approved procedural entries tagged for it, D54); the Coach
changes instructions only by proposing such an entry (old line, new line, evidence), so approving
is the change and entry versions keep every earlier one. `whoami` returns the hat and agent menu;
the read-only tool `role { slug }` loads a role for the session without changing who signs the
writes. Approval items carry a suggested `memory_type`, and an approved entry can be asked about
only to re-type it. The Agents page shows each role's hat, what it is doing now and its
instructions. Keepers run as book recipes in the person's model; the Coach's recipes are a first
version until the research on agent self-improvement (D55, still open) refines them.
**Keeps:** hard rules 1 to 3 and 7; D26 (a role adds no rights); generic tables.

### D59. The brain view's Focus mode is built

**Date:** 2026-11-29. **Decided by:** shammai asked to build the brain model and its focus mock
([vision/brain-model/brain-focus.html](vision/brain-model/brain-focus.html)); details settled while
building ([vision/BRAIN-MODEL-BUILD.md](vision/BRAIN-MODEL-BUILD.md)).
**Decision:** the brain view gets a Focus mode on one part, drawn on its own 2D canvas in the same
star style: clusters by memory type (on the Board, the newest goals), the part's Keepers on the
inner orbit, each hat as an arc with its Workers, the other parts small in the corners, and a hat
lens. The panel has three tabs (part, Agents, the picked agent with Doing now and its instructions
folded away). It reads only existing routes, the agents' activity for the first 20 profiles, and
changes nothing. On a phone the drawing sits above the panel and the hat chips sit above the
part chips.
**Keeps:** D40 (the brain view reads, never writes), D57 (activity is the person's own).

### D60. Keepers wake through Board jobs; done goals can be archived or sent to Long-term memory

**Date:** 2026-11-29. **Decided by:** shammai asked that the Inbox wake the Secretary, the
Secretary's routing wake the Librarian, and a done goal have a button to archive it or move it to
Long-term memory with the Librarian's help.
**Decision:** the server queues Keeper jobs as Board tasks in a built-in **Keepers** project per
brain, one standing goal per Keeper. The person approves a Keeper's standing goal once (that turns
it on; rejecting turns it off), and jobs queued after that are pinned at once because their text
is fixed server text with ids only. A capture into an Inbox queues one Secretary job (never two
waiting, never from a Keeper's own writes); keeping entries in Long-term memory through an
approval queues one Librarian job. A done goal's card has **Send to long-term memory** (queues the
Librarian's `file-goal` job and turns the Librarian on, since the person asked) and **Archive**
(`goals.archived_at`; the goal leaves the board and can be unarchived). Jobs run when a connected
model or the person's scheduled routine takes them (`recipe:keeper-jobs`). This is the first part
of D25 part 4 (triggers), with the Board as the activation queue.
**Keeps:** hard rules 1 and 3 (nothing is pushed or run by the server; Keepers only propose, and
only a person archives, sends or approves), D20 (only the person's own approval lets a task run),
BUILD-PLAN rule 5 (no server LLM).

### D61. The brain moves: Connections, and a livelier Focus mode

**Date:** 2026-11-29. **Decided by:** shammai asked for moving rings around a focused part, and
for a button that shows how all the parts connect.
**Decision:** a Connections button draws the brain model's five flows between
the parts as moving arrows with their names (numbers on a phone, listed in the panel). Focus mode
moves more (clusters turn, stars drift, orbits turn faster). Everything stays still under reduced
motion, and nothing is written.
**Keeps:** D40 (the brain view only reads), D59.

### D62. "About your brain" is its own page; rings only in Focus

**Date:** 2026-11-29. **Decided by:** shammai asked for an about section in the sidebar (like
Agents and Approvals) that shows the brain in full as on the sign-in page, splits it on a click
(a button on a phone), and carries the sign-in page's information; and for rings only when a part
is in focus.
**Decision:** a new page, `/about`, after Book in the sidebar: the whole brain at the sign-in
page's size, Split into parts / Whole brain, part chips that pick a part and bring its card into
view, one card per part with the sign-in page's guide, and the list of connections. The brain view
keeps splitting by itself and its part panel stays short; the fixed Connections map moves to this
page, and the brain view will later show only live flows (what is moving now). The split brain draws no rings around the
picked part; Focus mode's orbits are the rings. The part chips wrap to two rows on a phone.
**Keeps:** D40 (only reads), D61.

### D63. The Coach learns from outside signals, proposes less and checks changes at 5, 10 and 20 tasks

**Date:** 2026-11-29. **Decided by:** shammai, after the Coach research
(docs/vision/COACH-RESEARCH.md).
**Decision:** refines D55's Coach. After a goal, successful or not, the Coach proposes at most 2
lessons per Worker, each "when X, do Y" with outside evidence (was up to 5). It learns from
rejections with reasons, redone or failed tasks and the person's comments, not from the approval
rate. An instruction change needs at least two independent signals, and an agent has one change
being checked at a time. A change is checked after 5, 10 and 20 of the agent's tasks: the Coach
proposes the rollback when redoing clearly rose, and at once when the person says it made things
worse (replaces "keep it if the next 5 tasks are not worse"). The Coach never grades or cites its
own proposals and never targets its own instructions or anyone's rights.
**Built now:** the Coach template's instructions (`packages/shared/src/agent-templates.ts`) and
the `goal-debrief` and `coach-instructions` recipes in the book.
**Later:** an instruction version per task, a server guard against whole rewrites, rework per
version, replay of past tasks on another model.
**Keeps:** D55 (the Coach, old line / new line / evidence, approval is the change); hard rule 3.

### D64. Hats are called identities

**Date:** 2026-11-29. **Decided by:** shammai: "change the name from hat to identity: I am a self
with different identities."
**Decision:** what D30, D42, D44 and D57 call a **hat** is shown as an **identity** everywhere a
person or an agent sees it: the web app (Agents page, brain view, Focus), the MCP tool
descriptions and arguments, `whoami` (`identity`, `identities`, `menu.identities[].identity`,
`menu.no_identity`), `role`, error codes (`identity_bound`, `no_such_identity`), the built-in agent
instructions, the book and the living docs (BRAIN-MODEL.md, AGENTS.md, PLAN.md). It pairs with
Self-memory (D55): one self, several identities. Memory tools take `identity`; `hat` stays
accepted as its old name so a client holding the old tool list keeps working. The database keeps
its names (`hats`, `hat_bindings`, `hat_id`, `capture_hat_id`), as do the REST paths under
`/api/v1/agents/hats` and the code, since only the web app calls them: renaming them would need a
migration and buys nothing a person sees. Hebrew has no hat label yet; when the app gains Hebrew
labels for it, it is זהות. Identities are still made by the person only, on the Agents page.
**Keeps:** D30, D42, D44 (an identity only narrows, never grants), D55, D57.

### D65. Keeper modes, schedules and the hourly heartbeat

**Date:** 2026-11-29. **Decided by:** shammai asked for a schedule per agent, a suggestion when a
goal finishes or a few Inbox items arrive with an approval to spawn the Keeper, and a sidebar
section to manage schedules; a PO, designer and researcher review shaped the details.
**Decision:** each Keeper has a mode, **Ask me** (default: each job waits for the person's
Approve on the Schedules page), **On its own** (jobs are ready at once; picking it approves the
standing goal) or **Off**, plus Pause, and a preset schedule (never cron) in the person's time
zone. The Secretary asks after 5 new Inbox items or one waiting 24 hours; a finished goal makes
the Coach ask to debrief it and the Librarian to file it. Asks push at most 3 times a day and
never 22:00 to 07:00. The person's hourly routine calls `keeper_heartbeat`, which queues each due
slot once (missed slots collapse) and lists the jobs it may claim. A new **Schedules** page in
the sidebar shows the heartbeat's health, each Keeper's mode, schedule, last and next run, and
the waiting jobs with Approve and Skip.
**Later:** run history, Run now, snooze, auto-pause after failures.
**Keeps:** hard rule 1 (the heartbeat only answers; the routine runs the jobs), hard rule 3
(only people change modes, schedules, approve or skip), D20, D60.

### D66. The brain view draws only the flows moving now

**Date:** 2026-11-29. **Decided by:** shammai: the connections should show "when agents are
working" and when there are suggestions moving from one part to another.
**Decision:** the split brain view draws an arrow for a flow only while it carries something, with
its count at the bend (only the count on a phone), and lists the same flows under "Moving now" in
the panel. Board tasks an agent holds now light Self-memory → Board and Long-term memory → Board;
agent notes written to the Inbox in the last hour light Board → Inbox; pending approval items for
entries light Inbox → Self-memory when they would be kept there, else Inbox → Long-term memory.
It is worked out in the browser from what the view already reads (entries, goals and held tasks,
pending approvals); nothing new is stored or asked of the server. The waiting rings around parts
go (D62: rings are Focus mode's); the arrows and the chip counts say what waits. The fixed map of
every flow stays on the About page.
**Keeps:** D40 (only reads), D61, D62.

### D67. On a phone the brain view's panel is a sheet that slides up

**Date:** 2026-11-30. **Decided by:** shammai, from a phone screenshot of Focus: the panel "should
slide up so the user can see the content (only on phone)".
**Decision:** at 760px and narrower the panel under the drawing has a handle. Tapping it or
dragging it up raises the sheet: the drawing shrinks to a strip (32% of the height, without the
part or identity chips) and the panel takes the rest. Scrolling the panel's content or picking an
agent raises it too; tapping or dragging the handle down lowers it. Wide screens keep the panel
beside the drawing. Reduced motion drops the slide. In Focus, a Keeper's name now sits on the
outer side of its orbit, so it no longer covers the type labels inside.
**Keeps:** D40, D62.

### D68. The heartbeat runs four times a day, not hourly

**Date:** 2026-11-30. **Decided by:** shammai ("do as recommended"), after an hourly routine
opened a new thread in the project every hour.
**Decision:** the recommended routine runs at 03:05, 08:05, 13:05 and 18:05 in the person's time
zone, five minutes after the default Keeper slots. A Keeper's first check-in looks back 12 hours
for a due slot (before: 1 hour), so a sparse routine does not miss it; later ones start from the
Keeper's last slot as before. The Schedules page calls a check-in stale after 10 hours (before:
2), since the longest gap is overnight. Approved Ask-me jobs wait for the next check-in.
**Keeps:** D65.

### D69. One app may hold several roles, and each write is signed by its role

**Date:** 2026-11-30. **Decided by:** shammai ("that is important: each agent writes in the app
with the role"), asking that one app (Muse, claude.ai) work as the Secretary and the Librarian and
that every write show the role that did it.
**Decision:** on the Agents page a connected app may be allowed several roles (`agent_bindings`
keyed by person, app and profile; migration 0021). Every MCP write tool takes an optional `role`,
and the write is signed `<app agent id>/<slug>` with that profile (`mcp/claude.ai/librarian`), so
entries, goals, tasks, comments and approval requests name the role. The server checks the slug:
it must be one of the app's roles, or, for an app with none, one of the person's own roles; another
person's role, or one the app was not allowed, is refused and nothing is written. One role stays a
fixed role (D26, D55) that signs every write; several roles with no `role` on a call sign as the app.
The `role` tool loads only an allowed role and tells the model to pass it on each write.
**Why the role comes from the call:** MCP here is stateless (one server per request), so a role
loaded in one call is gone at the next. The app part of the signature still comes from the token
(hard rule 2); the role part is a label the person allowed, and it grants no rights (D26): every
REST check runs unchanged, and human-only actions stay human-only. A Keeper's signed writes count
as the Keeper's own, so they do not queue another Keeper job (D60).
**Keeps:** D26, D55. **Changes:** D25's "one role per app".

### D70. An agent may ask to file an approved entry in another memory

**Date:** 2026-11-30. **Decided by:** shammai ("do that": the Librarian files, after an approval,
into Long-term memory; the Secretary proposes where each Inbox item goes), after the Librarian
could not move the 4 Coach lessons shammai had already approved (409 `invalid_state`).
**Decision:** `request_approval` accepts an approved entry with `save_to` a memory other than its
own (a file item, `file: true` on the request). On the approval page it reads "Already kept: this
asks to keep it in the part you pick, too", with Save to (the part it is in is not offered). A yes
keeps the person's own copy there, exactly as Save to does for a proposed entry (D39): approved,
authored by the person, with an `entry:<id>` ref back. A no leaves the entry where it is, still
approved. With no `save_to`, or `save_to` its own memory, an approved entry is still refused
unless it asks only for a `memory_type` (D57).
**Why:** the Secretary routes the Inbox and the Librarian files into Long-term memory, but an
item the person approved in the Inbox first had no way out. The person's yes on the page is the
only thing that files it (hard rule 3); the agent only asks.
**Keeps:** D31, D39, D57.

### D71. The first part of Long-term memory is named "Long-term memory", not "Notebook"

**Date:** 2026-11-30. **Decided by:** shammai ("It should not be general but long memory?"), after
an approval page still showed "Save to: Notebook" although D55 renamed Notebooks to Long-term
memory.
**Decision:** a new brain's first part of Long-term memory is named "Long-term memory"; migration
0022 renames every default part still named "Notebook" (a name the person chose stays). There is
no rename of parts: the brain keeps its fixed parts (Self-memory, Long-term memory, Inbox, Board),
and areas of life such as Work or Family are identities (D53), not parts.
**Keeps:** D53, D55.

### D72. Approve all at once, and the Secretary asks at most once a day

**Date:** 2026-11-30. **Decided by:** shammai ("yes"), after "there are so much inboxes, can we
make a way that I can approve all proposals at once, or can we use the Secretary to approve for
me?", on the recommendation of an Approve all button plus one Secretary card a day, and no
approving by the Secretary.
**Decision:** with two or more requests waiting, the Approvals page shows an **Approve all** bar
(at the top, and fixed at the bottom on a phone). Every item starts ticked, as on each card; the
bar sends every request as the person left it: ticked items are approved (with their Save to and
memory type), items marked Reject are rejected, unticked items are left as they are, and a
request with nothing picked is not sent, so it stays waiting. The Secretary queues at most one
triage job a day: none while its last job is under 20 hours old, whatever the trigger (five new
Inbox items, its daily slot, an item waiting a day). Its job already sends one approval, so that
is one Inbox card a day.
**Why not let the Secretary approve:** the person's approval is what makes an entry true in the
brain (hard rule 3); if an agent could approve, its guesses would become facts. Approve all keeps
the yes with the person and makes it one tap. Rules the person writes for themselves ("auto-keep
Coach lessons") are a possible later step, not part of this.
**Keeps:** D31, D39, D65. **Changes:** D65's "five new Inbox items queue a job" now waits for the
day to pass.

### D73. The Librarian may ask, in one request, to archive done goals

**Date:** 2026-11-30. **Decided by:** shammai ("let the Librarian send you a single approval card
that archives them all"), offered against an "Archive all done" button.
**Decision:** `request_approval` takes a goal item with `archive: true`. It may name only a goal
that is approved, has tasks that are all done, is not archived and is not a Keeper's own goal
(else 409); everything else about the request is as D31 and D39 (up to 20 items, pinned, 60
minutes, item by item, works with Approve all from D72). The person's yes archives each ticked
goal through the same code as the Board's own Archive (D60), so Unarchive brings it back; a no
leaves the goal on the Board as it is. A goal archived on the Board meanwhile reads as already
archived; any other change (a new task, say) blocks the request, and nothing is applied. The book
gets a recipe, `archive-done-goals`: the Librarian lists done goals already filed in Long-term
memory and asks once for all of them; `file-goal` ends by pointing to it.
**Why not a button:** a button would archive without the Librarian checking each goal is filed;
the request keeps the yes with the person and shows what will leave the Board.
**Keeps:** hard rule 3 (agents never archive; only the person's yes does), D31, D39, D60, D72.

### D74. Agents can list approval requests without knowing their ids

**Date:** 2026-11-30. **Decided by:** shammai ("update the tools to pull the id to see if there
was an approval"), after a check showed an agent that lost a request's id could not learn the answer.
**Decision:** a read-only MCP tool `list_approvals { hours? }` (default 24, at most 168) returns
every approval request made in the person's brains in that window, newest first, whatever its
status, with each item's outcome, `requested_by` and the link. It calls
`GET /api/v1/approvals?since_hours=N`; without `since_hours` the route still lists only pending
requests, as the Approvals page expects. The book's approval chapter and `track-work` recipe say
to use it before claiming or reporting when the id is not at hand.
**Why not put approval news in every tool reply:** that changes every tool's output and its cost;
one tool the agent calls at the natural steps it already has (before claim, after report) is
enough. It can be added later if agents still miss answers.
**Keeps:** hard rule 3 (it never approves), hard rule 4 (membership-filtered, tested), D31, D39.

### D75. Goals and tasks record the identity they belong to

**Date:** 2026-11-30. **Decided by:** shammai ("if it's code implementation it should tie to work,
and it should be recorded with the identity that does the goal and tasks").
**Decision:** `goals.hat_id` is the identity a goal was proposed under: the agent's lens
(`propose_goal { identity }`) or the identity its app is bound to. `tasks.work_hat_id` is the
identity a task was last claimed under: the agent's own, else its goal's; it stays after the
report. Both are on the wire as `identity_id`, and the Board card shows the identity's name. A
claim under another identity than the goal's is refused (403 `identity_mismatch`); an agent with
no identity may claim any task. No foreign keys (like `capture_hat_id`), migration 0023. The book
tells agents to pass the identity on `propose_goal` and `claim_task`, code and the job being Work.
**Why refuse a mismatched claim:** an identity only narrows (D30); Work's goals are done as Work,
so a Home-bound app does not pick up the job's tasks. It never grants anything.
**Keeps:** D30, D44, D64 (identity lens), hard rule 2 (the bound identity comes from the token).

### D76. The Consolidator reads only what is new, links only real entries, and copies count once

**Date:** 2026-11-30. **Decided by:** shammai ("Go and merge"), after the first hand run of the
Consolidator on the real brain (Digest approval 9c1ccaca, all 5 cards kept).
**Decision:** three fixes the run showed were needed before the Consolidator runs on its own:
1. **Refs must be real.** An agent's `entry:<id>` ref must be a full id of an entry in the same
   brain, or the write is refused with 400 `unknown_ref` (capture and `report_task` lessons).
   In the first run the model put a made-up id in a card and nothing caught it. A person's own
   copy (D70) is not checked; it carries refs already stored.
2. **A cursor.** `search` takes `since` (ISO time): only entries created after it. `role` returns
   `last_write_at`, the newest entry that role signed, and says how to pass it, so a Keeper reads
   only what came in since its last run instead of the same 30 items every night (28 of 30 were
   already filed in the first run).
3. **Copies count once.** When a kept copy (D70: same title, ref `entry:<original>`) and its
   Inbox original both match, search and the context packet show the copy only. The original
   stays stored and readable with `get`.
**Keeps:** hard rule 3 (agents still only propose), hard rule 4 (the ref check and `since` stay
inside the caller's workspace filter), D22, D70.


### D77. The Keepers get their own page, off the Board

**Date:** 2026-12-01. **Decided by:** shammai: asked why the Keepers board has open goals, said
"Go", then picked "Own Keepers page, off the Board" so Keepers are not confused with the normal
projects' working-memory Board.
**Decision:** the four standing Keeper goals (D60) stay open on purpose: approving one turns that
Keeper on. So they leave the Board:
1. The Board's project picker no longer lists the built-in Keepers project (slug `keepers`).
2. The sidebar's "Schedules" page is now **Keepers** (path `/schedules` stays, `/keepers` works
   too). Each Keeper card shows its state (On, Asks you first, Paused, Off, Not turned on), its
   mode and schedule as before, and a jobs line (waiting for you, queued, running, done, failed)
   with a **Jobs** button that opens the standing goal's job list.
3. That dialog has no Archive, Send to long-term memory or Cancel; modes change on the card.
4. A link to a Keeper's goal (`/goals/<id>`) opens it on the Keepers page (`/keepers/<id>`).
5. The brain view's Board part leaves the standing goals out of its list; a Keeper holding a job
   still shows as working.
**Web only:** no route, schema or permission changes. The Keeper is found from the standing
goal's title ("Secretary: ...", server text from keeper-catalog.ts).
**Keeps:** D60, D65, D72.

### D78. The interface speaks five languages and runs right to left; the UI library is shammai's copy

**Date:** 2026-12-01. **Decided by:** shammai: asked for a Hebrew interface with right-to-left
layout, one string catalog and a language picker in a new Settings section ("go build the full
plan"), then added Russian, Arabic and Spanish, asked for the library to be fixed so every app
gets it ("we copied it ourselves, do the change in our repo"), and for the picker on the sign-in
page too. Research: https://claude.ai/artifact/VEuPAdeCoz7fAo9unF35ZT.
**Decision:**
1. Only the interface is translated: titles, labels, buttons, tooltips, screen-reader names,
   empty states, dates and counts. What people and agents write (entries, summaries, goals,
   comments, documents), embeddings and search stay as written. Everything agents read (MCP tool
   descriptions, the book, error codes, recipes) stays English.
2. Languages: English (source), Hebrew, Arabic, Russian, Spanish. Hebrew and Arabic run right to
   left: `<html lang dir>` flips the page, CSS uses logical properties, people's own text shows
   with `dir="auto"` (and fields with `unicode-bidi: plaintext`), so a Hebrew title in the English
   app reads as written and the other way round. Arrows and chevrons that point along the line
   turn around (`.flip-rtl`), and the task diagram is mirrored: its first tasks sit on the right.
   A test (`i18n/logical-css.test.ts`) fails on a physical side in CSS or inline styles, unless the
   line says `/* physical */` (screen coordinates, like the diagram's pan and zoom).
3. panel-frame-ui comes from shammai's copy, github.com/hamilton-sky/hamilton-sky-panel-frame-ui,
   as a tarball in `vendor/panel-frame-ui/` built from a pinned commit by `pack.mjs` (as
   seeded-codegen does), until its changes are on npm. The copy owns the right-to-left layout,
   the language provider, the components' own words in all five languages, the picker and the
   typed message catalogs, so every app on it switches the same way.
4. The choice is kept in localStorage `sky-brain-lang`, mirrored to a cookie of the same name,
   and on the account (`person_settings`, `PATCH /api/v1/me/settings`, a person only), so a
   person's devices agree. The last pick wins: a pick goes to the account at once, or is marked
   unsaved while signed out (the sign-in page's picker) and sent up at the next sign-in;
   otherwise opening the app takes the account's language. Until the person picks, the
   browser's language decides. The sign-in and consent pages are built per request in the
   cookie's language, else the browser's `Accept-Language`, else English. The list of languages
   lives in `packages/shared/src/languages.ts`. `public/lang-init.js` sets `lang` and `dir`
   before paint, like `theme-init.js`.
5. One catalog: `apps/web/src/i18n/`, a folder per language and a file per area of the app.
   English holds every key; the others are typed against it, so a missing key fails the build.
   Errors show by code (`error.<code>`), never the server's English, outside English. A test
   (`i18n/hardcoded.test.ts`) fails when a .tsx file puts words straight into the page: JSX text,
   or literals in labels, titles, placeholders and descriptions. The language folders' index
   files list the same areas on purpose, so jscpd skips them (`.jscpd.json`).
6. A **Settings** page (`/settings`, the gear at the foot of the side panel) holds Language and
   Theme; the theme picker leaves the top bar. The sign-in and consent pages carry the same two
   pickers in their top bar: a language pick reloads the page in it and is sent to the account
   after sign-in.
**Keeps:** D28 (panel-frame-ui shell), D53 (memory type labels, now from the catalog).

### D79. Settings offers colour palettes; sky-brain's own looks stay the default

**Date:** 2026-12-01. **Decided by:** shammai: asked for a colour style picker in Settings, "the
same concept" as Pathly Studio's palettes, after the languages (D78), and approved the goal.
**Decision:**
1. Settings gets a **Color palette** card: one preferred palette for dark and one for light, as
   swatches. The theme (light, dark or the device's) moves between the two, as in Pathly.
2. The palettes are panel-frame-ui's (shammai's copy, D78): Nord, Mocha, Solarized, Dracula and
   Rosé Pine for dark; Solarized Light, Latte, Paper, Rosé Pine Dawn and Mint for light. They come
   from Pathly Studio's set, tuned so text and muted text keep 4.5:1 on every background (a
   library test checks). Pathly's own two brand looks are left out.
3. sky-brain's own looks, Constellation Night (dark) and Dawn Star Chart (light, D28), are
   offered first and stay the default. Choosing one leaves `<html>` without `data-palette`, so
   `theme.css` applies as before. A named palette sets `data-palette`, and `palette.css` maps
   the sky, stars, brain, layer and memory-type colours from its `--pf-palette-*` colours.
4. The pick is kept in this browser only (localStorage `sky-brain-palette`, `dark,light`), like
   the theme; `public/theme-init.js` applies it before paint. The sign-in and consent pages keep
   sky-brain's own looks.
**Keeps:** D27 and D28 (Constellation Night and its light look), D78 (Settings, the library).

### D80. Projects belong to an identity; an agent under an identity sees only its work

**Date:** 2026-12-02. **Decided by:** shammai: asked for a Parent identity with a project per
child, and that the Board can switch identity and show only that identity's projects, "so a
worker does not confuse" Work with Parent; asked to merge it to main.
**Decision:**
1. A project may belong to one identity (`projects.hat_id`, no foreign key, like `goals.hat_id`).
   The person picks it on New project and can change it on Edit project
   (`POST /api/v1/projects/:id/identity`, people only: moving a project changes which agents see
   it). An identity is not deleted while a project belongs to it.
2. The Board's toolbar gets an **Identity** switch (All identities, or one): one identity shows
   only the projects that belong to it. The pick is kept in this browser (`sky-brain.identity`).
3. **The identity wall.** An agent working under an identity (an app bound to it, or `identity`
   named on the call) sees only projects and goals of that identity or of none. Another
   identity's project or goal answers 404, as if it were not there: in `list_projects`,
   `list_goals`, `get_goal`, `next_task`, `claim_task`, `propose_goal`, `add_tasks` and
   `rename_project` (resolveScope, findGoal, findTask). An agent's new project belongs to its
   identity, and it may name no other.
4. A goal proposed in a project takes the agent's identity, else the project's; a claim on a goal
   with none works under the project's.
5. A person, and an agent with no identity, still see everything: the wall only narrows (D30).
**Changes:** D75's claim under another identity than the goal's is now a 404 (the goal is behind
the wall) instead of 403 `identity_mismatch`, which stays only as a second check inside the
claim.
**Keeps:** D30, D44 (identities narrow, never grant), D64 (the name "identity"), D75.


### D81. Agents read Keeper schedules and propose changes; only the person's yes applies one

**Date:** 2026-12-16. **Decided by:** shammai: approved the goal "Let agents read Keeper
schedules, propose changes, and keep the heartbeat running" (no Keeper job ran from Dec 2 to Dec
16, and agents could not see or change the Schedules page).
**Decision:**
1. MCP `list_keeper_schedules` (read-only, any member) returns the Schedules page's view: each
   Keeper's mode, schedule, paused, last and next run, waiting jobs, the time zone and the last
   heartbeat. Another brain is 404.
2. MCP `propose_keeper_change` (writers of the brain, agents included) stores a
   `keeper_proposals` row with only the settings to change and changes nothing. A change that
   would change nothing is 409.
3. A proposal is asked about with a new approval item kind, `keeper_change`, through
   `request_approval` like every other proposal. It is pinned to the proposal's status and the
   Keeper's mode, schedule and paused at that moment, so a change on the Schedules page before
   the answer supersedes the request. The item's title reads now → proposed.
4. The person's yes applies it in the approval's transaction through the Schedules page's own
   code (`applyKeeperChange`: save, On its own approves the standing goal, `keeper.settings`
   audit). A no marks the proposal rejected; an expired request applies nothing.
5. `POST /api/v1/keepers/:slug` stays people only; agents still cannot approve (hard rule 3).
**Keeps:** D31 (approval requests), D65 (modes and schedules), D77 (the Keepers page).

### D82. One health report says what needs the person's attention

**Date:** 2026-12-16. **Decided by:** shammai: approved the goal "Continuity, health and daily
briefing". Asking the brain what to improve found one memory entry, while the Board held 35 goals
and a Keeper heartbeat that had been silent for two weeks; nothing surfaced the stop.
**Decision:**
1. A new top package, `packages/insights`, above approvals, holds read models across the brain's
   parts (health, then resume and the briefing). Each part computes its own findings with its own
   visibility rules (board: projects the caller sees, D80; memory: the entry scope and agents'
   trust filter; approvals: `listPending` / `listRecent`), and insights only composes them.
2. `GET /api/v1/insights/health` and MCP `health` (read-only, any member; another brain is 404)
   return five indicators, each `ok`, `warn` or `alert` with a headline and findings
   (`code`, `level`, `text`, `refs` such as `goal:<id>`):
   - agents: the heartbeat never checked in or is older than 12 hours while a Keeper is on
     (alert); ready Keeper jobs unclaimed for 24 hours (alert); jobs waiting for the person (warn).
   - projects: failed or blocked tasks of the last 7 days; approved goals with work left and no
     task touched for 14 days (abandoned); drafts older than 3 days; new tasks waiting for approval.
   - approvals: pending, expiring within 15 minutes, expired unanswered this week.
   - memory: more than 20 proposed Inbox items; proposals undecided for 7 days; Inbox items
     fading within 2 days; entries with the same title (kept copies count once, D76); agent facts
     or decisions with no refs; approved hypotheses unchanged for 30 days.
   - knowledge: entries with topic `question` that no `answer` entry refs.
3. Thresholds live in `HEALTH_LIMITS` (`packages/shared/src/health.ts`). The report only reads;
   a finding is for the person to act on (hard rule 1).
**Keeps:** D65/D68 (heartbeat), D76 (copies count once), D80 (identity wall).

### D83. Any app resumes where another stopped: `handoff` and `resume`

**Date:** 2026-12-16. **Decided by:** shammai: approved the goal "Continuity, health and daily
briefing" ("make switching between Claude, Codex, Muse and any future AI feel like continuing the
same conversation").
**Decision:**
1. A new table `handoffs` (board owns it; migration 0031) holds where a session stopped on a
   project: summary, done, in progress, blocked, decisions, one next step, refs, branch, goal. It
   is append-only (a trigger refuses UPDATE; deleting the project removes it): the next handoff
   supersedes the last.
2. A handoff is working memory, not knowledge, so it needs no approval. Writers of the project
   leave one (people and agents, an everyday action, D45; viewers 403; another brain or a project
   behind the identity wall 404). Secrets are refused (422); instruction-like text is stored held
   and agents read it as withheld (hard rule 6). Lasting decisions still go through capture.
3. `resume` (MCP; `GET /api/v1/insights/resume`) takes a project by id or by name (`project:
   "sky brain"`), or the one with the newest activity, and returns the last three handoffs, the
   Board's recently done, in-progress, failed and ready tasks, drafts and new tasks waiting for the
   person, recent decisions (memory search, kind decision), the health findings that touch the
   project plus every alert (D82), one `next_action`, evidence links and `text`: the briefing
   fenced as quoted data like the context packet (hard rule 7).
4. `next_action`: the handoff's next step when it is newer than the Board's last change; else a
   failed task, a ready task, or an approval to ask for. An alert is put first ("First tell the
   person: ...").
5. The server instructions and the book's `session-start` point at `resume` and `handoff`; new
   recipes `resume-work`, `handoff` and `check-health`. `POST /api/v1/insights/handoffs` mirrors
   the tool.
**Keeps:** D45 (everyday actions), D80 (identity wall), the context packet's fence.

### D84. Decisions carry their history: replaces, contradicts, depends on, confirmed by, valid until

**Date:** 2026-12-16. **Decided by:** shammai: approved the goal "Continuity, health and daily
briefing" ("understand which decisions are current, replaced or contradictory").
**Decision:**
1. A new table `entry_relations` (memory owns it; migration 0032) links an entry to another:
   `replaces`, `contradicts`, `depends_on`, `confirmed_by`, or to a date: `valid_until`. Each has a
   one-line `reason` and a status. Entries stay append-only; a relation never edits one.
2. A person's relation is approved at once. An agent's (MCP `relate`, `POST
   /api/v1/insights/relations`) is `proposed` until a person approves or rejects it (`POST
   /api/v1/insights/relations/:id/decide`, people only, hard rule 3). Writers only (viewers 403);
   both entries must be readable by the caller and in one brain (else 404). One live relation per
   pair and kind (409).
3. When the person approves a proposed decision whose approval item names `revises` or
   `contradicts` (D-trusted handoffs review evidence), the relation is recorded in the same
   transaction, so the history needs no second step.
4. MCP `decisions` (`GET /api/v1/insights/decisions`, `q?`) returns each decision's state: `current`,
   `replaced` (by which, and why), `contradicted` (an approved contradiction that no replacement
   settles), `expired` (past `valid_until`) or `proposed`, with `depends_on`, `confirmed_by` and the
   relations waiting for the person. Only approved relations between approved entries change a
   state; a related entry the caller cannot read is left out (D80).
5. The health report's memory area adds contradicted decisions, expired decisions and agent
   relations waiting (D82).
**Keeps:** D31 (only people decide), the append-only entries.

### D85. A daily briefing across projects, and agent performance from outside signals

**Date:** 2026-12-16. **Decided by:** shammai: approved the goal "Continuity, health and daily
briefing" (sprint 4: "build the daily briefing and measure cross-agent performance"; "measure
whether the mistake happens again").
**Decision:**
1. MCP `briefing` (`GET /api/v1/insights/briefing?days=1`) reads every project the caller may see
   (up to 8, newest activity first, only those that moved or have something waiting): done,
   in-progress, blocked, waiting for the person, the last handoff; plus up to 7 priorities (health
   alerts, approvals about to expire, approvals the person owes, a failed task per project,
   contradicted decisions), decisions changed in the window, agent performance and a fenced `text`.
2. MCP `agent_performance` (`GET /api/v1/insights/agents?days=30`) counts, per agent id with its
   signing role (D69), from the append-only task events: claimed, done, failed, released, leases
   left to expire (counted against the holder that lost it, from the `reclaimed` event's
   `from_actor`) and redone (failed, then done); from entries: the person's approved, rejected and
   undecided proposals; and approved lessons tagged for the agent's role (D54).
3. Lesson recurrence: failures per claim before and after the agent's newest approved lesson, in
   the window. This is the Coach's evidence that a lesson stopped a repeated mistake; small
   numbers prove little and the Coach's rule of two independent signals stays (coach-instructions).
4. Both only read. Neither ranks agents by their own reports or by approval rate alone.
**Keeps:** D54 (skills), D69 (writes signed by role), the Coach recipe's evidence rules.

### D86. The web app polls only while it is visible, and at most once every 30 to 60 seconds

**Date:** 2026-12-17. **Decided by:** proposed (PR); shammai to approve on merge. The Vercel free
plan's 4 hours of Fluid Active CPU a month ran out on 2026-12-17.
**Decision:**
1. Every poll is a function run on Vercel. The Board, the Approvals page, the brain view and its
   focus mode poll through one hook (`apps/web/src/usePolling.ts`) that stops while the page is
   hidden (another tab, a minimised window, the phone app in the background) and reads at once when
   the person comes back after a full interval.
2. Intervals: Board 30 s (was 15), Approvals 30 s (was 20), brain view and focus mode 60 s (was
   20). One brain-view read fans out to up to 15 requests and focus mode to up to 22 more, so the
   brain view was the costliest page to leave open.
**Keeps:** D16 (Express on one Vercel function), live agent signals in the brain view (D53).
