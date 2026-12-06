# Commands for trusted handoffs

Use the repository's Node 22.12+ (22.x) and pinned pnpm. Set `FLOW_ROUND_REVIEW=on` for the final review to include tickets that already received a boundary review. Fast mode uses a working web build for the pre-ticket smoke check. Ticket 01 owns the known failures on the base revision.

Setup: `pnpm install --frozen-lockfile`
Smoke: `pnpm --filter @sky-brain/web build`
Build: `pnpm build && pnpm --filter @sky-brain/server build:vercel && node tools/vercel-bundle-check.mjs`
Test: `pnpm test`
Lint: `pnpm lint`
Typecheck: `pnpm typecheck`
Security: `pnpm health`
Run: `pnpm dev`
Profile: `fast`
Gate: `end`
Lanes: `1`
Sensitive: `apps/server/src/auth/, apps/server/src/mcp/, packages/memory/src/, packages/approvals/src/, packages/kernel/src/, packages/board/src/workspaces/, packages/db/, packages/shared/src/, .github/workflows/`
Shared: `apps/web/src/api.ts, apps/web/src/i18n/, packages/shared/src/approvals.ts, packages/approvals/src/approvals/, apps/server/src/testing/`
Acceptance: `pnpm exec vitest run --root plans/trusted-handoffs/acceptance --testTimeout 60000 --hookTimeout 60000`

The real Postgres suite runs separately in CI and as a ticket check. Supply TEST_DATABASE_URL for a disposable PostgreSQL database with pgvector. The health command uses the repository’s existing RepNix baseline. The independent acceptance tests live outside all workspace package test roots.
