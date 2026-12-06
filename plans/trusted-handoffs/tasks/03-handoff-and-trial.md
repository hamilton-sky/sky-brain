# Prove the handoff and prepare a reproducible two-week trial

Type: task
Status: resolved
Blocked by: 01, 02
Test first: yes
Level: 2
Touches: docs/CONNECT.md, docs/MEASURE-STEP2.md, bench/README.md, bench/trusted-handoffs/, bench/results/, apps/server/src/mcp/, apps/server/src/testing/, apps/server/src/memory/, packages/memory/src/, packages/board/src/tasks/

Add the first-use walkthrough and an integration fixture through the existing public MCP and human review interfaces. A Claude client captures the decision, rationale and source and requests approval. A person reviews it in the app. A fresh Codex client claims the related task, recovers the approved decision in its packet and retrieves the supporting source. Include a conflicting unapproved proposal. Give each step its next action, expected evidence and success state. Run the walkthrough locally in the actual clients when their authenticated sessions are available, recording the client versions and outcome. Record the independent first-tester outcome when observed.

Correct the measurement plan before recruitment. Use the existing seeded-codegen project on the Sky Brain Board. Provide a runnable scorer, an empty input template, a synthetic test fixture and an aggregate report format. Alternate usual notes/issues and Sky Brain in comparable handoffs, using fresh sessions. Pre-record the intended decision/reason and log project, model, difficulty, source citation, followed decision, repeated mistake, re-explanation and minutes explaining, correcting and reviewing. Join original agent Inbox proposals to the first qualifying human review in the same workspace. Include rejected and revised proposals and handle reopened items, duplicate events, window boundaries, and empty arms.

## Not in this ticket

- Recruitment, client signoff and trial results require participants. Record prerequisites, owner, next action and pending evidence if these are unavailable.

## Done when

- `pnpm --filter @sky-brain/server exec vitest run src/mcp/trusted-handoff.test.ts` prints `passed`. Implement this new test with two independently identified clients, human approval, claim/context/get, provenance, reason, source links and correct trust on both proposals.
- The guide can be followed from setup through the receiving client’s citation. Name client versions and tester results only for actual live runs. Distinguish local fixture evidence from live testing.
- `node --test bench/trusted-handoffs/score.test.mjs` exits zero for the new pilot scorer. Tests cover first human review and the exact seven-day cutoff, late reviews, younger pending proposals, missing observations, both arms, denominators and all three time buckets. Report rates/counts for each arm and total human minutes per comparable handoff.
- State the day-14 decision in the kit with a day-21 final clearance update. Expand only with fewer repeated mistakes, lower total human time and ≥70% seven-day clearance. Route failed criteria and insufficient samples as specified. Write actual aggregate results under bench/results/ only following observation; identify any remaining external checks with dates or triggers.
- Supply reproducible commands and pending external checks for the conductor's final report. After resolution the conductor runs the full gate, independent acceptance tests and final feature review and records real PostgreSQL evidence from the release revision.

```check
$ pnpm --filter @sky-brain/server exec vitest run src/mcp/trusted-handoff.test.ts
exit 0
prints passed
$ node --test bench/trusted-handoffs/score.test.mjs
exit 0
```

## Reference

- spec.md §§3–5, docs/CONNECT.md, docs/MEASURE-STEP2.md and apps/server/src/mcp/.
- The new test files named above are kept outside the independent plan acceptance suite.

## Answer


**Implemented**

- Added a Claude → human review → fresh Codex walkthrough and a local integration fixture
  covering verified OAuth client identity, both trust states, the rationale and source links.
- Added the seeded-codegen trial kit with a private input template, read-only audit export,
  synthetic fixture, scorer and publication procedure for day 14 and day 21.

**Checks**

- `pnpm --filter @sky-brain/server exec vitest run src/mcp/trusted-handoff.test.ts` passed (1 test).
- `node --test bench/trusted-handoffs/score.test.mjs` passed (5 tests).
- Synthetic CLI and PGlite audit export smoke checks passed. Focused ESLint, Prettier and
  `git diff --check` passed.

**Live evidence**

- Ordinary-notes baseline on seeded-codegen `ee444ac` used two fresh Claude Code 2.1.337
  sessions. Both recovered the decision with citations. Human minutes were unmeasured.
- Release owner records the production handoff with both client versions after Claude MCP
  sign-in. First-time tester records the uncoached outcome once both clients are authenticated.
  Pilot lead starts the two-week trial after those checks and the timed review pass.
  Day-14 aggregates and day-21 final clearance are pending real observations.
