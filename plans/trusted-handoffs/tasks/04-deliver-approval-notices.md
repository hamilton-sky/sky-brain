# Deliver and acknowledge approval notices across MCP reconnects

Type: task
Status: resolved
Blocked by: 01
Test first: yes
Level: 3
Review: full
Touches: apps/server/src/mcp/, apps/server/src/approvals/, apps/server/src/auth/, apps/server/src/testing/, packages/approvals/src/approvals/, packages/kernel/src/actor/, packages/shared/src/approvals.ts, packages/shared/src/actor.ts, packages/db/src/, packages/db/drizzle/, docs/CONNECT.md, docs/vision/book/, apps/server/src/book/, packages/board/src/agents/, docs/PLAN.md

Commit the failing additive MCP contract test in a test-only commit first. Use a real MCP tool result through the public endpoint, then run that same contract check after implementation. Follow mcpServerFactory, mountMcp, addRoleOnRegister, signAs, hatLens, runAs, registerApprovalTools and the human decision path before implementing. Save the verified recipient when creating the MCP request, in the same transaction. Reuse the request’s existing committed human decision to derive eligibility. Preserve legacy records and all existing callers. Use indexed recipient and unacknowledged decision lookups. Keep the returned batch bounded and deterministic even when some candidates have lost visibility. Use the active call’s current permissions for both delivery and acknowledgement.

Add a result decorator covering every successfully executed tools/call. Inspect how registration wrappers compose so validation, role refusal, request-scoped AsyncLocalStorage and selected lens remain authoritative, including custom read responses; avoid accidentally widening an existing tool’s operative permissions. Allow a validated read-only notice-role selection when a multi-role app needs it. Treat explicit lens arguments consistently for request, read and acknowledgement. Keep the original response intact if there are no accessible decisions, the tool failed, or notice lookup is unavailable. A read has no delivery side effect; acknowledgement is a conditional, retry-safe write. Make the ack discoverable through tool descriptions and the existing connection guide. Use generic ack responses to prevent existence disclosure.

## Not in this ticket

- Subscriptions, client-side polling, mobile/web push and background delivery. The conductor owns the final independent review.

## Done when

- `pnpm --filter @sky-brain/server exec vitest run src/mcp/approval-notices.test.ts` passes the new integration file covering actual tool text on unrelated reads and writes, absence of polling, approval/rejection/mixed status and fresh sessions. The primary JSON block, custom text and structured data remain byte-equivalent to the original output when compared with a controlled baseline.
- Pending, expired, superseded, legacy/unattributable and rolled-back requests produce no notices. Only explicit ack clears a decision. Tests cover concurrent/repeated reads and acknowledgements, reconnect, a lost response, more than five eligible decisions, and overdue inaccessible records ahead of an eligible one.
- Isolation tests cover two people, same-host distinct OAuth registrations, app-level/fixed/explicit different roles, role rebinding, bound/explicit/no identity, colliding slugs and permission removal. Test that inaccessible IDs and unknown IDs yield indistinguishable acknowledgement responses with no unintended receipt changes.
- Original handler errors, bad input, denied role/lens and thrown handlers yield no notice or receipt effects. A failed optional notice read preserves a successful handler’s response and leaves its write executed once. A fresh client can find the acknowledgement command and use approval_status for the allowed item details.
- The migration works on an existing database and a fresh one; earlier approvals keep their prior behavior. `pnpm --filter @sky-brain/server test:pg` passes against the real PostgreSQL/pgvector test instance. Cover concurrent ack and durability after construction of a fresh server.

```check
$ pnpm --filter @sky-brain/server exec vitest run src/mcp/approval-notices.test.ts
exit 0
prints passed
$ pnpm --filter @sky-brain/server test:pg
exit 0
prints passed
needs disposable real PostgreSQL with pgvector and TEST_DATABASE_URL
```

## Reference

- spec.md §6, apps/server/src/mcp/route.ts, apps/server/src/mcp/server.ts, apps/server/src/mcp/role-signing.ts, apps/server/src/mcp/hat-lens.ts and apps/server/src/mcp/tool-result.ts.
- packages/db/src/approvals-schema.ts and packages/approvals/src/approvals/approvals-decide.ts. The new approval-notices.test.ts belongs beside the existing MCP integration fixtures.

## Answer

The requesting MCP client receives up to five decisions per successful call. Notices survive reconnects and repeat until acknowledged under the same verified client, role and identity. Six notice integration tests passed, the MCP and approvals regression run passed 99 tests, and all six real PostgreSQL tests passed on both fresh and upgraded databases. The upgrade retained an earlier human decision without assigning it a recipient.
