# Trusted handoffs between AI clients

**Outcome.** A person approves a project decision in Sky Brain. Days later, a fresh agent in another client picks up the work, follows that decision and can show where it came from. The team spends less time reviewing and correcting work overall.

**Starting point.** On 6 December 2026, commit `dbcb507` built successfully, but lint and typechecking failed. The workspace suite had 995 passing tests and three failures. Use this as the baseline for the implementation.

## 1. Make identity-scoped sharing consistent

- [ ] Put entry-level visibility in one reusable memory policy. Apply it to search, individual reads, context packets and the operations that use them, including revisions and approval items. Preserve existing workspace-wide memberships and owner-only Self-memory.
- [ ] Make accepting an invitation and creating the membership one transaction. Grant the role and identities from the pending invitation that the transaction actually accepted. Make a second sign-in safe to retry. If cancellation loses a race to acceptance, show the owner the actual outcome.
- [ ] Run the same access cases through REST and MCP where supported. Include two identities in a shared Inbox, single- and multi-identity invitees, a workspace-wide member and legacy entries without an identity. Exercise both orderings of acceptance and cancellation using separate real Postgres connections.

**Done when** the same actor sees the same allowed entries across all read paths, existing owners retain their expected access, and a successfully cancelled invitation cannot grant membership.

Start in [memory access](../../packages/memory/src/entries-service.ts), [memory search](../../packages/memory/src/search.ts) and [sign-in grants](../../apps/server/src/auth/on-sign-in.ts).

## 2. Finish the approval loop and restore green CI

- [ ] Use the database row’s identity field when building the list of save destinations. Fix the single-identity fallback in capture. Cover the picker for editors with one and several allowed identities.
- [ ] Let the requesting agent read the allowed outcome of each item after a mixed decision. Keep hidden item text private and recheck the reader’s current permissions. Test approval, rejection, skip, and access removed since the request.
- [ ] Move the Team page strings into the existing language catalogs. Update the `whoami` contract test for `identity_ids` and retain its workspace isolation assertions.
- [ ] Run lint, typechecking, workspace tests, web build, Vercel bundle check, real-Postgres tests and the repository health check. Configure the existing CI check as required for merges to main if it is not already required.

**Done when** a scoped editor can choose an allowed destination, the requesting agent can report the actual outcome, and CI passes on the revision proposed for release.

Start in [approval destinations](../../packages/approvals/src/approvals/approvals-wire.ts), [approval visibility](../../packages/approvals/src/approvals/approvals-service.ts), [the mixed-decision test](../../apps/server/src/approvals/approvals-items.test.ts) and [CI](../../.github/workflows/ci.yml).

## 3. Make one cross-client handoff easy

- [ ] Add a short first-use walkthrough to the existing connection guide. In Claude, capture a project decision with its reason and source, then request approval. In the web app, review it. In a fresh Codex session, claim a related task and ask for the decision and its reason.
- [ ] Use the existing capture, approval, claim, context and get operations. At each step, show the next action and how the user can tell it succeeded. Show the source and approval state in the receiving client.
- [ ] Turn the walkthrough into an integration fixture with two client identities, an approved decision and a conflicting proposal. Verify the packet and source links automatically. Separately run the walkthrough in the actual clients and record which client versions completed it.

**Done when** a first-time tester completes the handoff from the guide without coaching, and the fresh client correctly identifies the approved decision, cites its source and treats the conflicting proposal as unverified.

Start in [the connection guide](../../docs/CONNECT.md), [MCP tools](../../apps/server/src/mcp) and [context packets](../../packages/memory/src/packet.ts).

## 4. Shorten daily review

- [ ] Extend the existing Approvals page. Group repeated requests about the same entry version and proposed change within the reviewer’s visible scope. Keep the individual sources and decisions accessible.
- [ ] For a revision, show the previous and proposed text together and highlight what changed. Put proposals explicitly identified as conflicting with an approved decision first. A link alone is insufficient evidence of a conflict. Preserve individual choices and the stale-version check when submitting a decision.
- [ ] Time the existing and revised views on the same representative queue. Include duplicates, independent proposals and a conflict. Record review time and mistaken approvals for each view.

**Done when** the reviewer can see what changed, inspect the source and resolve the conflict individually. The revised view should take less time without increasing mistaken approvals on the sample.

Start in [Approvals](../../apps/web/src/Approvals.tsx), [ApprovalCard](../../apps/web/src/ApprovalCard.tsx) and [review choices](../../apps/web/src/approvalDecision.ts).

## 5. Run a two-week trial on another project

- [ ] Before recruitment, fix the [measurement plan](../../docs/MEASURE-STEP2.md). For each agent-created Inbox proposal, measure the time from creation to its first qualifying human review. Report the seven-day clearance rate only for proposals old enough to have a full seven-day window. Show younger pending proposals separately.
- [ ] Choose one team that already uses two AI clients. For comparable handoffs, alternate its usual notes and issues with Sky Brain, using fresh sessions. Record the intended decision and reason before each handoff. Keep the project, model and difficulty comparable and record any differences.
- [ ] For each handoff, record whether the agent followed the latest decision, cited the source, repeated an earlier mistake or needed the human to explain it again. Record minutes spent explaining, correcting work and reviewing proposals. Report counts with denominators and time per handoff for both groups.
- [ ] Start the trial after steps 1–4 pass. At day 14, publish aggregate results in `bench/results/` and apply the decision below. Allow the final week's proposals to age seven days before reporting their final clearance rate.

**Decision.** Expand to a second team if the pilot shows fewer repeated mistakes per handoff, less total human time per handoff including review, and at least 70% of eligible proposals reviewed within seven days. If review costs erase the savings, revisit step 4. If agents still miss approved decisions, inspect failed handoffs from step 3. If there are too few comparable cases to decide, extend the trial and report the sample size.

## 6. Recognize human approval decisions on the next MCP tool call

When a person decides an MCP approval request, the originating agent should learn the outcome while continuing its work. The next successful tool call in the same authorized context carries a short additional text block visible to the model, including when a new client session makes that call.

### Public behavior

1. Submit an approval through `request_approval`, then approve or reject it through the existing human approval endpoint or page. A committed human decision on the request makes its notice available. A pending request, expired request, superseded request, rolled-back decision or failed attempt produces no decision notice. A mixed decision reports the existing request-level status. Read the individual visible outcomes using `approval_status`.
2. Call any registered MCP tool, including a read such as `whoami` or `book`, or a normal write. Run the original handler once. Preserve all existing content blocks, their order, `structuredContent`, metadata and error conventions. If there are notices, append one MCP text block containing bounded JSON with an `approval_notices` array of objects with exactly `request_id` and `status`. Status is `approved` or `rejected`. This text is visible to an ordinary model that consumes the tool’s content. With zero eligible notices, return the original response as-is. Only tool results carry notices. Initialization and listing tools never deliver or acknowledge them.
3. Return up to five eligible requests per response, oldest decision first with request ID as a stable tie breaker. Repeat each notice until explicitly acknowledged. A reconnect, token refresh for the same person and OAuth registration, new server instance or dropped response must preserve unacknowledged notices. Acknowledging the first batch makes subsequent eligible notices available.
4. `ack_approval_notice { request_id }` acknowledges only that requester’s currently accessible, decided request. Return a generic success for both the first permitted acknowledgement and its retries. For a valid but unknown, ineligible or inaccessible ID, use the same generic response without changing anything. Checking `approval_status`, listing approvals and ordinary tool use never acknowledge a notice. Do not attach notices to failed tools or act on notices during such calls. If fetching notices fails after a tool succeeded, return that original success and preserve pending notices.
5. Match the authenticated person, exact verified OAuth client ID, effective signing role (or app without role) and effective identity lens (or absent lens). Recheck workspace membership, role binding and current access to the request and its items. A call with a different lens, changed permissions or a role the person did not authorize receives nothing about the other scope. Preserve isolation of same-host OAuth registrations and identically named roles from different accounts. No request IDs, hidden item text, source, reason, decisions by item, counts, user identifiers or metadata from another scope may appear in the notice or acknowledgement response.
6. Recognize the fixed or explicitly selected role for the current call. A role chosen on a previous call is not a reusable credential. For multi-role apps, read-only tools may take an optional validated `notice_role` selector to receive notices for that role without changing the tool’s own actor or output. Without that selector their default scope is the app’s fixed role or app-level identity. Writes use their actual signer. Preserve `identity`/`hat` and app-bound lens behavior. A caller with an explicit lens must be able to request and acknowledge within that lens. Use stable IDs for profile and identity equality.

### Boundaries

Use the existing authenticated MCP route and human approval decision transaction. The decision record is authoritative. Keep delivery state in the database. Legacy or non-MCP requests with no verified recipient metadata remain readable via existing approval APIs. There is no historical attribution by host or name. This feature requires neither a polling loop nor a stream, push, email or background job.

### Acceptance

An independent tester creates the request through MCP, submits a human decision, and calls an unrelated tool via a new session. The first payload remains intact, and the appended text contains the matching request ID and status. A second call repeats it. Acknowledging twice succeeds and the next call omits the acknowledged notice. Exercise rejection, mixed decisions, bounded batches, transport and handler errors, no-notice cases, changed permissions and different same-host clients, roles and lenses. Confirm the original write runs exactly once and a failed call leaves receipt state untouched.

## Delivery order

Land the sharing and approval fixes first. The handoff fixture and review-screen work can then proceed independently. Prepare the pilot scorecard while those changes are in development so the team can capture a baseline before the new workflow reaches testers.
