# Enforce identity sharing and finish the approval loop

Type: task
Status: resolved
Blocked by: —
Test first: yes
Level: 3
Review: full
Touches: packages/memory/, packages/approvals/, packages/kernel/src/, packages/board/src/, packages/db/src/, packages/db/drizzle/meta/, packages/shared/src/, apps/server/src/, apps/web/src/App.tsx, apps/web/src/Projects.tsx, apps/web/src/TeamPage.tsx, apps/web/src/api.ts, apps/web/src/i18n/, apps/web/src/approvalDecision*, apps/web/src/ApprovalCard.tsx

Centralize entry visibility for list, search, direct read, packet, revision/version, and approval-item operations. Exercise direct and derived references, current membership and owner-only Self-memory. Make invitation acceptance and grant one conditional transaction using the accepted row’s current data. Cancellation must report the committed state. Verify sign-in retry and preserve existing memberships.

Use the memory row’s actual identity field in the approval destination picker, fix capture’s one-identity fallback, and expose each allowed decision to the original requesting agent after mixed results. Recheck authorization at read and decision time. Protect item text, sources, reasons and metadata where visibility has been lost. Localize Team strings in all five catalogs. Update whoami’s workspace/identity assertions while retaining the other-workspace case.

Repair the two baseline TypeScript diagnostics, three failing tests and actual RepNix findings. Format the baseline files listed by Prettier, including only whitespace changes to existing migration snapshots. Keep the existing CI and health baselines, and preserve coverage while fixing the cause of failures. Verify whether the existing CI check is required on main; if an authorized administrator or repository access is unavailable, record the outstanding action and check name.

## Not in this ticket

- The reviewer’s grouping and diff presentation belong to the review-screen ticket.

## Done when

- REST and MCP agree at every supported entry point for a single-identity invitee, multi-identity invitee, workspace-wide member and owner. Cover two identities in a shared Inbox, legacy null identities, cross-workspace data, revision history and Self-memory.
- A requesting agent sees the allowed approve, reject and skip outcomes after a mixed decision. Revoked access hides restricted content. Both scoped editor picker cases and capture fallback pass. The localized Team interface and whoami contract pass the existing tests.
- Both orderings of accept and cancel run on separate real connections. Acceptance yields precisely the role and identities on the claimed row. A successful cancellation prevents a grant. Repeated sign-in is safe. `pnpm --filter @sky-brain/server test:pg` prints `passed`.
- `pnpm lint && pnpm typecheck && pnpm test` exits successfully and prints `passed`. RepNix verifies the unchanged health baseline with `pnpm health` and exits zero.
- The web build succeeds and the Vercel function loads with the expected missing-environment guard. Record the required-check status for main or the administrator follow-up.

```check
$ pnpm --filter @sky-brain/server test:pg
exit 0
prints passed
needs disposable real Postgres with pgvector and TEST_DATABASE_URL
$ pnpm lint && pnpm typecheck && pnpm test
exit 0
prints passed
$ pnpm health
exit 0
```

## Reference

- spec.md §§1–2, packages/memory/src/entries-service.ts, packages/memory/src/search.ts and apps/server/src/auth/on-sign-in.ts.
- packages/approvals/src/approvals/approvals-wire.ts and apps/server/src/approvals/approvals-items.test.ts.
- Existing CI workflow, package scripts and repository health configuration.

## Answer

**Built**

Started at `44aaf42`. The test-only commit is `81b75c7`.

- Centralized memory and entry visibility in `entry-visibility.ts`. Direct reads, searches, packets, revisions, history, roster reads, goal documents and approval items use current workspace membership, identity and Self-memory rules. Structured sources are checked at capture and filtered when read.
- Made sign-in claim pending invitations and grant from the returned rows in one transaction. Cancellation returns the accepted or cancelled state after the competing transaction resolves. The Team interface reports that state in all five catalogs.
- Fixed the scoped capture fallback and notebook picker. The requesting agent can read the recorded approve, reject and skip outcomes. Rejected entry text and associated metadata stay hidden from the agent. The request becomes unavailable if any item falls outside the reader's current scope.
- Updated the `whoami` contract, added REST/MCP and PostgreSQL coverage, fixed baseline TypeScript, formatting and repository health findings, and verified that the formatted migration JSON has the same content.

**Proof**

- The focused `pnpm --filter @sky-brain/server exec vitest run --maxWorkers 2` runs passed 62 tests for approvals, MCP, sharing, invites, projects, claiming and agent reads, and 47 tests for memory, goal documents, sharing and claiming. The sharing matrix compares REST and MCP with one identity, two identities, workspace-wide access and ownership. It exercises two identities in one Inbox, legacy entries with no identity, Self-memory, revisions, links, attached documents, a different workspace and a subsequent scope change.
- The mixed approval test verifies the original agent sees approve, skip and reject outcomes. The sharing tests verify the request is unavailable after access changes and exercise one-identity capture and a derived entry reference. Both scoped notebook-picker cases passed. The Team catalog and logical CSS checks passed all 3 tests. The final approval and sharing run passed 18 tests. The independent destination and handoff acceptance files passed all 3 tests. The `whoami` test verifies the scoped identity grant and keeps the other-workspace assertions.
- `pnpm --filter @sky-brain/server test:pg` passed all 5 tests on PostgreSQL with pgvector. Both invitation orderings use separate connections. The test checks the committed role and identities, cancellation before acceptance, and repeated sign-in.
- `pnpm lint` and `pnpm typecheck` passed. `pnpm health` exited zero with type safety, lint, formatting and tests passing. RepNix reported 54 findings covered by the unchanged baseline and zero new findings. The separate full `pnpm test` command is left to the conductor's gate.
- `pnpm build && pnpm --filter @sky-brain/server build:vercel && node tools/vercel-bundle-check.mjs` exited zero. The function reached the expected missing-`DATABASE_URL` guard. GitHub ruleset 28858896 is active for `refs/heads/main` and requires the `check` status.

**Decisions**

- Treat legacy untagged entries as workspace-wide data. A scoped member needs an allowed capture identity, and a notebook's own identity must also be in scope when present.
- Preserve the approval request's existing requirement that all pinned items remain in the reader's scope. Permit the original requester to read a recorded rejection while withholding rejected entry text, destination and related metadata.
- Preserve existing memberships with a conflict-safe insert from the current invitation row. Report a cancellation that loses to acceptance as accepted.

**Shortcuts taken**

None.


**Review fixes**

- The gate's original `pnpm health` reported one nested test finding without the command, test name or failure output. Both fresh commands, `pnpm health --details` and the exact `pnpm health`, exited zero with three Vitest workers. The exact rerun reported all nine test providers passed and 54 existing baseline findings with zero new findings. RepNix runs the workspace-wide command and the individual package commands, and the reproduction showed overlapping server runs. The original failure could not be attributed to a test or to timing. No code, test expectations or configuration changed in the rework. If it recurs, `pnpm health --format json` includes the failing provider and captured output.
- Fresh PostgreSQL verification passed all 5 tests. Lint, typechecking and both builds exited zero. The Vercel bundle check printed `vercel-bundle-check: ok`. GitHub again reported ruleset 28858896 requiring `check` on main. The gate's separate `pnpm test` passed 1,002 tests before the health finding. Another standalone full suite remains the conductor's gate.

- Round 2: Moved reference visibility into the shared entry wire renderer. Capture, search, direct reads, revisions, approvals and rejections now apply the same visibility policy when forming the response. Search still checks links in one batch. Version snapshots store refs internally, but the historical wire contract omits them. REST/MCP sharing assertions cover search references and the historical response shape, and the owner revision assertion confirms a visible link is kept.
- Reverification passed 121 server tests across memory, MCP memory tools and approval items, 26 memory package tests and all 5 real PostgreSQL tests. Lint, typechecking, the web build and the Vercel bundle guard passed. The main ruleset is active and requires `check`. The full workspace suite and RepNix health check are left to the conductor's gate.

**For later tickets**

- Ticket 04 can use the same scoped approval read when checking receipt eligibility. The existing approval author label identifies the requester for the status view. Ticket 04 still needs to bind delivery receipts to the exact verified OAuth registration, effective role and identity lens.

**Round 3**

- The MCP role tool passes the authenticated actor through the role card, skills query and last-write query. The last-write cursor uses the same entry scope and trust rules as direct reads. The human-only activity route still projects the person's activity. The adjacent goal-document projection already uses the authenticated actor and both visibility rules.
- The actor contract failed at `d9839b0`. The final focused run passed all 39 tests across role cards, signing, Keepers, MCP memory tools, sharing and goal documents. The new integration test compares the role card against direct reads with a bound identity, a second identity, quarantined data and a separate workspace.
- The signing fixture uses distinct profile creation timestamps. When two profiles shared a timestamp, the list correctly used its slug tie-breaker, which disagreed with the fixture's expected creation order. The test still checks both exact ordered lists.
- The fresh PostgreSQL run passed all 5 tests. The web build and Vercel bundle check passed. The direct import printed the expected missing environment guard. Main currently requires the `check` status. The standalone workspace tests and RepNix health check are left to the conductor's gate.

**Round 4 review fixes**

- Bound the requester-only exception to the requesting person, the exact verified OAuth registration and the stable signing profile ID. The request-creation transaction records the registration and profile in its existing private audit event. Rows without verified provenance use normal access rules. Current workspace and item access still apply, and rejected entry content stays hidden.
- Added a validated optional signing role to `approval_status` and `list_approvals`. Both reads use the caller's current role bindings. The role selection is per call.
- The test-only commit `ba0bf48` reproduced the expected legacy denial and signing-role contract failures across three assertions. The focused suite passed 68 server tests, 6 approvals package tests and 17 web tests. It exercised mixed outcomes, private provenance, a role the app cannot use, the legacy request path, current sharing scope and cross-workspace reads.
- The fresh PostgreSQL run passed all 5 tests. Lint and typechecking passed. The web and Vercel builds passed, and the bundle check confirmed the missing-environment guard. GitHub ruleset 28858896 still requires `check` on main. The standalone full workspace suite and RepNix health check are left to the conductor's gate.
- Ticket 04 can reuse the verified OAuth client ID and effective signing profile supplied by the MCP context. Its identity-lens and notice receipt checks belong in that ticket.

## Review findings (round 1, gate (full))

gate: output in .feature-flow/state/gate-trusted-handoffs.log
gate: Build: pnpm build && pnpm --filter @sky-brain/server build:vercel && node tools/vercel-bundle-check.mjs
gate: Test: pnpm test
gate: Lint: pnpm lint
gate: Typecheck: pnpm typecheck
gate: Security: pnpm health
gate: Security failed after 1m49s. the last lines of its output:

> sky-brain@ health .
> repnix check

Repository health check

RepNix ran the health checks that are configured and active in this repository.

STATUS   CHECK                    RESULT         PROVIDER
PASS     Type safety              passed         apps/server typecheck, apps/web typecheck, bench/book typecheck, packages/approvals typecheck, packages/board typecheck, packages/db typecheck, packages/kernel typecheck, packages/memory typecheck, packages/shared typecheck
PASS     Linting                  passed         script:lint
PASS     Formatting               passed         Prettier
WARN     Tests                    1 finding      apps/server test, apps/web test, packages/approvals test, packages/board test, packages/db test, packages/kernel test, packages/memory test, packages/shared test, script:test
WARN     Dead code                12 findings    Knip
WARN     Duplication              42 findings    jscpd

1 new finding need attention at the configured severity threshold. 54 existing findings are tracked by the baseline.

Next: run repnix check --details to see what each finding means and where to start.
 ELIFECYCLE  Command failed with exit code 1.

## Review findings (round 2, spec review)

SPEC

- REST and MCP entry visibility: NOT MET - `packages/memory/src/entry-use-cases.ts:164` and `:173` return revision and decision responses without the reference filter used by `get` and `search`. A scoped editor can receive a linked entry ID that the same entry’s read response hides.
- Approval outcomes, revocation, scoped pickers, capture fallback, Team localization and whoami: MET (conductor) - the passing suite covers mixed outcomes, revoked access and both picker cases. All five catalogs contain the Team strings.
- Invitation acceptance, cancellation and retry: MET (conductor) - `pnpm --filter @sky-brain/server test:pg` passed. The test checks both lock orderings on separate connections and verifies the committed grant.
- Lint, typecheck, tests and health: MET (conductor) - both checks passed. The migration snapshots and journal retain identical JSON values.
- Web build, Vercel guard and main required-check status: MET - Vite built 312 modules. Importing the rebuilt function printed `DATABASE_URL must be set on Vercel; refusing to start`. The map records main’s initial status and the administrator follow-up. Generated files remain in the ignored build directories.
- scope: OK
- test first: OK - the conductor observed the tests fail at `81b75c7` before the production changes.

REVIEW: FAIL

## Review findings (round 3, quality review)

QUALITY

1. blocker packages/board/src/agents/agent-roster.ts:97 — The MCP role card discards the agent’s bound identity and reads skills as the person. It can return skill IDs, titles, summaries and last-write timestamps from memories outside the agent’s identity scope. Pass the authenticated actor through `roleCard`, `skillsOf` and `writesBy`, and verify that the role card honors the same visibility rules as direct reads.

Lint, typechecking, workspace tests, all five real-Postgres tests, health, web build and Vercel bundle checks passed. The builds left ignored output in `apps/web/dist` and `apps/server/dist`. The tracked worktree is clean.

REVIEW: FAIL

## Review findings (round 4, quality review)

QUALITY

1. blocker packages/approvals/src/approvals/approvals-service.ts:301 — Two OAuth registrations on the same HTTPS host can share an author string. For the same person and role, the second registration qualifies for the requester-only exception and can read a rejected item’s outcome and the request reason. Store and compare the verified OAuth client ID when granting that exception. Keep historical requests without a verified client ID out of the exception.
2. major apps/server/src/mcp/approval-tools.ts:144 — A multi-role app can sign a request with an explicit role, but `approval_status` and `list_approvals` read as the app’s default actor. Once an entry is rejected, the original signer cannot retrieve the mixed decision. Let both reads select a currently authorized signing role and use it for requester matching.

Reviewed workspace, membership, role, identity lens, OAuth client and signer inputs, invite email and state transitions, memory and entry IDs, refs, version history, goal documents, approval IDs, decisions, reasons and save destinations. The builds left generated files in `apps/web/dist` and `apps/server/dist`.

REVIEW: FAIL
