# sky-brain: notes for agents working in this repo

## What this repo is

sky-brain is a shared, typed knowledge store for people and AI agents, hosted on Vercel (docs/DECISIONS.md D16).
People sign in with Perminister. Agents connect over MCP or REST. Read [docs/PLAN.md](docs/PLAN.md)
before you change anything; it is the contract for the current design.

## Hard rules

These come from the security review behind the plan. Do not weaken them.

1. **Context, not execution.** No endpoint may start, stop or steer a run, a process or a
   command anywhere. sky-brain sends data, never commands. A device may pull, and
   run without confirmation at the device, tasks from goals its own person approved in
   sky-brain (D20); sky-brain never pushes them.
2. **Identity comes from the token or session only.** Never trust an author, role or user id
   sent in a request body.
3. **Agents cannot write rules, approve, reject, release or delete.** Agents cannot write to
   the workspace (global) scope. Enforce this on the server, with tests.
4. **Every query is filtered by workspace membership.** Any new query needs a test that proves
   another workspace cannot read it.
5. **Tokens only in the `Authorization` header.** Never in a URL or query string.
6. **Every write is scanned for secrets** and size-capped. Instruction-like or web-sourced text
   is quarantined.
7. **The `context` packet is fenced.** Entries are rendered as quoted data with kind, status,
   author and source. Only approved rules appear in the rules section.

## Code rules

- TypeScript, strict mode. One file, one concern. Keep files under 400 lines; split before
  adding to a big file.
- Shared types and zod schemas live in `packages/shared`. Do not copy them.
- A comment states the rule the code keeps. Cite a decision as `(D47)`; leave the history (which
  plan step built it, what it replaced) to `docs/DECISIONS.md` and git.
- Tests: Vitest, with PGlite for the database. A change to permissions or trust rules needs a
  test for the allowed case and for the refused case.

## Layout

```
apps/server      API (/api/v1), MCP (/mcp), auth (/api/auth), serves the web build
apps/web         React app
packages/shared  entry types and zod schemas
packages/db      Drizzle schema, client, migrations (packages/db/drizzle), createTestDb
packages/kernel  actor, guards (secret scan), scope, http helpers, run tokens
packages/memory  memories, entries, comments, the context packet, the memory router
packages/board   goals, tasks (claim, report), goal documents, projects, devices
packages/approvals approval requests and web push
packages/insights  read models across the parts: health, handoffs' resume, the briefing
docs/PACKAGES.md the package split (db, kernel, memory, board, approvals) and border rules
docs/            plan, roadmap, decisions, tickets
vercel.json      Vercel project (build, function, rewrites)
```

## Commands

Node 22 (`>=22.12`) and pnpm 10 (`packageManager` in `package.json`).

```
pnpm install --frozen-lockfile   install exactly what pnpm-lock.yaml pins
pnpm lint                        ESLint and prettier --check
pnpm typecheck                   tsc --noEmit in every package
pnpm test                        Vitest in every package
pnpm health                      RepNix: typecheck, lint, tests, dead code, duplication
                                 (new findings only; existing ones are in .repnix-baseline.json)
pnpm build                       build the web shell (apps/web/dist)
pnpm dev                         build the web shell, then run the server on one port
node tools/dev-smoke.mjs         start pnpm dev, wait for /healthz, print `healthz 200`, stop it
pnpm --filter @sky-brain/db exec drizzle-kit generate
                                 write a migration after changing packages/db/src/schema.ts
pnpm --filter @sky-brain/server exec auth generate --config src/auth/cli-config.ts --adapter drizzle --dialect postgresql --output ../../packages/db/src/auth-schema.ts -y
                                 regenerate Better Auth's tables after changing its plugins
                                 (keep cli-config.ts in step with auth.ts), then drizzle-kit generate
```

Auth versions are pinned exactly (their MCP pieces move fast): `better-auth`, `@better-auth/mcp`,
`@better-auth/cimd`, `@better-auth/oauth-provider` and the CLI `auth` at 1.7.15, and
`@modelcontextprotocol/server` at 2.4.0. Upgrade them together and regenerate the schema.

Environment:

- `PORT`: the server's port (default 3000).
- `DATABASE_URL`: Postgres; required when `NODE_ENV=production`.
- `PGLITE_DATA_DIR`: dev only; default `.pglite` under `apps/server`; `memory://` for in-memory.
- `NODE_ENV`: `pnpm dev` sets `development` itself (in `apps/server/src/dev.ts`).
- `PUBLIC_URL`: the origin people and MCP clients reach (`https://sky-brain.vercel.app`); required
  in production, `https://` with no path or trailing slash. Default `http://localhost:<PORT>`,
  which matches the local-dev Perminister client (origin `http://localhost`, any port).
- `BETTER_AUTH_SECRET`: required in production, at least 32 characters. Default with a dev
  PGlite folder: a random value kept in `sky-brain-auth-secret` inside that folder, so it lasts as
  long as the dev database (the jwt() keys are encrypted with it). With `memory://` or
  `DATABASE_URL` outside production: a random value per process; set it yourself there.
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` or `https:`): web push for
  approval alerts (D36); push is off unless all three are set. Make the pair with
  `npx web-push generate-vapid-keys`. Never write the private key into the repo, a test or a log.
- `RESEND_API_KEY`, `INVITE_FROM_EMAIL`: workspace invite email via Resend. Use a sender on a
  verified domain. Without both, invitations are saved but not emailed; an owner can retry from
  Team after configuring them. Never commit the API key.
- `EMBEDDINGS_API_KEY`, `EMBEDDINGS_PROVIDER` (`voyage`, the default, or `openai`), and optional
  `EMBEDDINGS_MODEL` and `EMBEDDINGS_URL` (an OpenAI-compatible gateway): hybrid search (D47).
  Without a key search is words only. Never write the key into the repo, a test or a log.
- `PERMINISTER_BASE_URL`, `PERMINISTER_APP_CLIENT_ID`, `PERMINISTER_APP_CLIENT_SECRET`: the
  Perminister app client, under the names Perminister hands out; required in production. The
  older `PERMINISTER_CLIENT_ID` / `PERMINISTER_CLIENT_SECRET` are still read as a fallback. Without
  all three there is no Perminister sign-in. Never write the client secret into the repo, a test
  or a log.

## Docs stay in sync

When code changes the behaviour described in `docs/PLAN.md`, update the plan in the same
commit. `docs/DECISIONS.md` is a log: add a new decision instead of rewriting an old one.

## Git

- Never push to `main` unless the user asks.
- Work on the branch you were given.
