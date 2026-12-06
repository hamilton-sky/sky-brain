# Map of trusted handoffs

## Destination

An agent in a fresh client can claim work and recover the current human-approved decision, reason and source. Reviewers see changes and can resolve individual items within their identity scope. The external trial measures whether this reduces repeated mistakes and total human minutes per handoff.

**Local bar.** `pnpm --filter @sky-brain/server exec vitest run src/mcp/trusted-handoff.test.ts` passes the two-client handoff through the public interfaces. The conductor also runs the independent spec acceptance suite, the full gate and a fresh feature review. Record the real PostgreSQL run and the release revision. Actual client versions, an uncoached tester’s result, review timing and the two-week trial have their own evidence requirements in the spec.

## How to work this

- Run `python3 scripts/flow-status.py trusted-handoffs` for readiness. Claim the lowest ready ticket by setting its status to claimed.
- Record the implementation and verification under the ticket’s Answer, mark it resolved, and append the decision here and any reusable finding to learnings.md.
- Start the fast conductor with `FLOW_ROUND_REVIEW=on` and the environment in commands.md. For the final full feature review, include all tickets, including the level 3 reviews already performed.
- After the boundary fixes, review-screen work and the handoff fixture can be developed independently. The closing evidence ticket depends on the review screen because the pilot starts after the review rehearsal.

## Decisions so far

- Reuse the existing entry, approval, Board, MCP and Team interfaces. Share entry visibility across reads and the mutations that resolve those entries.
- Prove invitation ordering on separate PostgreSQL connections. The normal PGlite suite is sufficient for deterministic permissions and handoff fixtures.
- Use the first qualifying human review of each original proposal for pilot scoring. Set the observation cutoff explicitly for the seven-day denominator.
- Use the seeded-codegen project already on the Sky Brain Board for the pilot. Record incomplete external checks with their owner, prerequisite and evidence still needed. Reserve dated trial results for actual observations.
- The conductor verified that main initially had no required checks and owns the administrator change and verification. The conductor is preparing an isolated real PostgreSQL service with pgvector for the race tests.

- 04 — After ticket 01, deliver a scoped, model-visible approval result on the requesting agent’s next successful MCP tool call. Keep it pending across reconnects until explicit acknowledgement. The ticket adds its own test-first MCP contract and joins the final full feature review.

- 01 — REST and MCP share the entry visibility policy. Invitation grants come from the claimed row, and approval status preserves all recorded item outcomes within the reader’s current scope.

- 01 — Apply current reference visibility in the shared entry wire renderer for reads and writes. Version history omits stored references.

- 01 — Role cards use the authenticated actor for skills and last-write visibility.

- 01 — Requester-only outcome reads require verified OAuth provenance and the effective signing profile. MCP approval reads can select an authorized role.

- 02 — Group proposals by their pinned operation and parameters, recheck explicit decision evidence through current entry permissions, and keep choices scoped to each original request.

## Open questions

- Which independent tester on seeded-codegen will complete the uncoached client walkthrough and timed review? Record participant evidence when it is observed.
