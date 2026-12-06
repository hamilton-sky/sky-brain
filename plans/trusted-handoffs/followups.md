# Follow-ups: trusted-handoffs

What the run left for later: minor findings of passing reviews, the findings a level 2 ticket passed with after 2 review rounds, and Done when checks this host could not pass. Each is a candidate for a cleanup ticket.

## 01-sharing-and-approval (left for later)

- 1. minor apps/server/src/mcp/role-signing.test.ts:154 — The mixed-outcome test verifies the original signer and a disallowed role. Add a regression assertion that a second OAuth registration on the same host, with the same person and authorized role, cannot retrieve the rejected outcome through either approval read. (quality review)
