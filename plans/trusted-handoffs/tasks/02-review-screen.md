# Group repeated proposals and show revision evidence

Type: task
Status: resolved
Blocked by: 01
Test first: yes
Level: 3
Touches: apps/web/src/, packages/approvals/src/, packages/memory/src/, packages/shared/src/, packages/db/src/, packages/db/drizzle/, apps/server/src/approvals/, apps/server/src/mcp/, apps/server/src/testing/, bench/trusted-handoffs/, docs/MEASURE-STEP2.md, docs/PLAN.md

Extend Approvals and ApprovalCard. Use the permission-filtered data from the first ticket. Carry the version pin, requested operation and all change parameters that distinguish proposals. Group exact duplicates across requests while retaining independently selectable items, sources and outcomes. Compare authorized previous and proposed text, including additions and removals. A conflict marker must refer explicitly to a visible approved decision. Treat ordinary references as ordinary references. Keep individual actions, destinations, ordering, accessibility and stale-version enforcement intact.

Prepare one representative queue with expected decisions for independent proposals, duplicates and an explicit conflict. Preserve the old view’s revision and directions for timing both views with that queue. Record elapsed review time and mistaken approvals per view when an independent reviewer is available. A deterministic UI test can validate the queue and decisions locally. Record participant-dependent timing under external follow-ups if it cannot be observed.

## Not in this ticket

- The two-client guide and two-week scoring kit are covered by the closing evidence ticket.

## Done when

- Two equivalent items for the same version and proposed change group together, while a different destination, operation, version or proposed edit remains separate. Expanding the group shows each source and choice. An approved decision explicitly marked as contradicted puts that proposal first.
- Revision comparisons show removed and added text, can be read without relying on color, and do not disclose restricted or unrelated versions. The UI preserves individual decisions, mixed actions and stale-item behavior.
- A repeatable fixture exercises the old and new views with the same cases and answer key. Report actual participant timing/mistakes when observed and identify missing participant evidence explicitly.
- `pnpm --filter @sky-brain/web test` prints `passed`, including grouping, conflict order, revision comparison, stale items and preservation of independent choices in the submit payload.

```check
$ pnpm --filter @sky-brain/web test
exit 0
prints passed
```

## Reference

- spec.md §4, apps/web/src/Approvals.tsx, apps/web/src/ApprovalCard.tsx, apps/web/src/approvalDecision.ts and packages/shared/src/approvals.ts.

## Answer

**Built**

- Started at `f0f4cc3`. The test-only commit `d4a5059` failed because the review grouping and comparison module did not exist.
- Added pinned review evidence to the approval request API and MCP tool. The human wire projection checks the proposal and both explicitly identified decision references against current workspace and entry permissions. Approval rechecks the item and decision pins.
- Added expandable proposal groups, conflict priority, linked sources, labeled text changes and independent choices to the approvals page. Mixed requests continue to submit their original item list. Localized the review controls in English, Spanish, Hebrew, Arabic and Russian.
- Added a repeatable queue in `apps/server/src/testing/review-queue.ts` and the baseline revision, participant brief and answer key in `bench/trusted-handoffs/README.md`.

- Updated `docs/PLAN.md` to record the approval behavior.

**Proof**

- `pnpm --filter @sky-brain/web test` printed 19 files passed and 88 tests passed. The review tests cover grouping across requests, destination, operation, version and edits, explicit conflict priority, removed and added lines, and separate reject, skip and approve choices.
- `pnpm --filter @sky-brain/server exec vitest run src/approvals src/mcp/memory-tools.test.ts` printed 5 files passed and 49 tests passed. The review suite verifies cross-workspace refusal, restricted decision omission, ordinary references, and stale-decision refusal without applying the proposal.
- `pnpm exec vitest run --root plans/trusted-handoffs/acceptance --testTimeout 60000 --hookTimeout 60000 review.test.ts` printed 2 tests passed. The independent test exercises the built UI with the real API.
- The fixture's `check-old` printed “Baseline browser queue passed.” The `check-new` run printed “Browser review passed” for es, he, ar, ru and en and “Mixed choices and stale-item outcomes passed.” The real Chrome submission rejected the archive proposal while skipping the repeated item in the same request, and approved the print margins while skipping the stale cover.
- Participant time and mistakes remain an external follow-up. The pilot owner needs an independent reviewer to complete both passes. The full workspace test command is left to the conductor's gate.

**Decisions**

- `revises` and `contradicts` are explicit approval item fields. Approval applies to the pinned proposal. A separate approved entry supplies comparison evidence and stays in place.
- Only a visible approved decision at the pinned version supplies review evidence. A changed or inaccessible decision blocks approval that depends on it. Explicit conflicts start unchecked and sort first.
- Grouping uses the proposal's workspace, item, pin, operation, destination, type and evidence. A request that shares one of its items with another retains one set of choices across the grouped cards.

**Shortcuts taken**

- The comparison is line-based. For unusually large comparisons the changed middle is shown as a whole to bound work in the browser. Both authorized versions remain readable in full.

**For later tickets**

- Use the same queue and answer key for the independent timing pass. Record actual elapsed time and mistakes and keep them distinct from automated browser results.
