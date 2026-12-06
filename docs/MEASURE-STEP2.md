# Two-week trusted handoffs trial

Use the existing **seeded-codegen** project on the Sky Brain Board. Start once sharing, approvals,
the cross-client walkthrough and timed review pass. The pilot lead recruits one team already
using two AI clients, confirms the release revision and agrees a minimum number of complete
matched pairs before looking at results. The pilot lead records the start in UTC, the client
versions and the planned handoffs.

## Collect comparable handoffs

1. Pair comparable tasks on the same project with the same receiving model and difficulty.
   Alternate ordinary notes/issues and Sky Brain. Use fresh sessions for both and the same
   access to the project in each. Record deviations and preserve unmatched observations in
   the private input. Use a dedicated trial workspace scope for the proposal export. If it
   also serves unrelated projects, identify original pilot entries at capture time and limit
   the export to them.
2. Before each handoff, privately record the intended current decision and its reason. After
   the handoff, record the citation supplied, whether the decision was followed, whether an
   earlier mistake was repeated, and whether a person had to explain it again. Verify the
   citation points to the supporting source. Log minutes spent explaining, correcting work and
   reviewing proposals separately. Log zero when no time was spent and leave missing readings
   blank. Start the timer when the person begins each activity and stop when it ends.
3. Populate [the input template](../bench/trusted-handoffs/input-template.json) privately using
   the schema in the [bench guide](../bench/README.md). Use [the audit export](../bench/trusted-handoffs/review-events.sql)
   via a read-only database role. Keep raw inputs, source links and database credentials out
   of the repository.

## Measure first review

The unit is the original agent capture into a short-term Inbox with proposed or quarantined trust.
Use its original capture audit event even if the entry has since changed trust or memory.
Join subsequent events on the workspace and the original entry ID. The first human approval,
rejection or revision that leaves approved trust counts. A tag change that leaves the proposal
pending does not count. Duplicate events and reopened items do not restart the clock.

The capture window starts at the recorded trial start and ends just before day 14's cutoff.
For each snapshot, observe review events up to and including its timestamp. After 168 hours an
original capture enters the denominator. A first human review exactly at 168 hours counts toward
clearance. Show late first reviews, eligible proposals still pending and younger pending proposals
separately. The mean time to first review uses only proposals with an observed qualifying review.

## Decide at day 14 and update at day 21

At day 14 the pilot lead saves the aggregate with the release revision, client versions, date,
sample sizes, exclusions and reasons in `bench/results/`. Use the scorecard decision on complete
paired observations. Expand to a second team when the Sky Brain arm has fewer repeated mistakes,
lower combined explaining, correcting and reviewing minutes per handoff, and at least 70% of
eligible proposals received a first qualifying review within seven days.

If review time erases the savings or clearance falls short, revisit the review workflow in
step 4. If agents miss approved decisions or fail to reduce repeated mistakes, inspect step 3
handoffs. If the minimum sample is unmet or there are zero eligible proposals, extend and report
the available sample sizes. Give any extension its own measurement window.

On day 21, rerun the scorer with the same original capture window and the later review export.
Publish the final clearance and record whether it changes the day-14 decision.

## Observed baseline and pending evidence

Two fresh Claude Code 2.1.337 sessions recovered the correct decision with citations using
ordinary notes on seeded-codegen revision `ee444ac` (2 of 2). Human minutes were unmeasured.
These observations precede the two-arm pilot.

The release owner needs authenticated Claude MCP and Codex sessions on the same release.
After Claude MCP sign-in, the release owner can record the live handoff and both client versions.
A first-time tester then follows the connection guide uncoached and records the outcome. The
pilot lead starts the trial once these checks and the timed review pass. Human trial aggregates
and final clearance are pending.
