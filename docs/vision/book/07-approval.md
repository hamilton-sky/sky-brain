# 7. Asking for approval

## Why you cannot approve

A model can be tricked. A web page or a shared note can contain text that makes a model write
"the person approved". So in sky-brain no tool approves, and nothing you write counts as the
person's answer. The person answers on sky-brain's own page, signed in, where you cannot reach.

## How to ask

1. Make the thing first: a draft goal (`propose_goal`), a proposed entry (`capture`) or a Keeper
   change (`propose_keeper_change`).
2. `request_approval { items: [{ kind: "goal" | "entry" | "keeper_change", id, save_to?, memory_type?, archive? }], reason }`.
   Up to 20 items in one request. `reason` is one line: why these should be approved. For an
   entry, `save_to` is a memory_id you suggest keeping it in (a part of Long-term memory, or
   Self-memory for a fact about the person) and `memory_type` the type you suggest; the person
   sees both preselected and may pick others. An entry that is already approved can be asked
   about only with a `memory_type` (a yes changes only its type) or with a `save_to` another
   part than the one it is in (D70: a yes keeps the person's own copy there, as Save to does).
   A no leaves it as it was, still approved. A goal is asked about as a draft (a yes approves
   it), or, with `archive: true`, as a done goal still on the Board (D73: a yes archives it, a
   no leaves it there). Only a goal whose tasks are all done can be asked to archive. A
   `keeper_change` (D81) shows the Keeper's settings now and as proposed: a yes applies it as the
   Schedules page would, a no leaves the Keeper as it is, and a change made on that page before
   the person answers means nothing is applied (ask again).
3. Send the person the **link** from the reply (`approval.url`, also in `next_step`) **in the
   same reply where you asked**, and ask them to open it. Say what they will see and that it
   expires in 60 minutes. A request the person never sees is never approved.
4. Keep using tools while they review. Your next successful call in the same app, role and
   identity can include an `approval_notices` text block with the request ID and overall status.
   Use `approval_status { id }` when you need item details, then call
   `ack_approval_notice { request_id }` once you have seen the decision.
5. Keep working meanwhile; asking never blocks you. Before you claim a task or report one, check
   what the person answered. Lost the id (a new chat, say)? `list_approvals` lists every request
   of the last 24 hours (`hours` up to 168) with its status and each item's `outcome`; find yours
   by `requested_by` and the item ids (D74).

## What the answer means

| status | Meaning | What you do |
| --- | --- | --- |
| `pending` | Not answered yet | Wait for the person; do not ask again |
| `approved` | At least one item is applied, here or already elsewhere | Read each item's `outcome`; carry on |
| `rejected` | The person said no to all of it | Ask what to change. Items they did not reject one by one stay as they were |
| `expired` | 60 minutes passed | Ask again only if it still matters |
| `superseded` | An item changed after the request was made | Nothing was applied. Ask again |

The person decides **item by item**: each item's `outcome` is `approved`, `rejected` (the entry
is rejected, the goal cancelled) or `skipped` (left as it was). An entry they kept in another
memory has `saved_as`: the id of their own copy there, which points back to yours.
If the person already decided an item somewhere else (the board's own Approve, say), the item
shows that `outcome` while the request is still open. When every item is decided that way, the
request reads `approved` (or `rejected`) and `decided_at` stays empty.

Limits: a request expires after 60 minutes, is decided once, and you may have at most 10 open
requests. Batch items into one request instead of asking one by one.

## What needs which approval

| Level | Examples | How |
| --- | --- | --- |
| 0 | `capture` into the Inbox; notes on a task you hold | No approval; it is already a proposal |
| 1 | Approve a draft goal or new tasks; keep an Inbox item | The approval link |
| 2 | Edit Self-memory, rules, book pages; release a quarantined entry | The link in the person's own session (and a passkey, later) |
| 3 | Sharing, identities, roles, connected apps | Only on the sky-brain web app, never through you |

## Tools in this chapter (generated)

- **request_approval** · writes · `items[]` (1 to 20, `{kind: goal | entry | keeper_change, id}`), `reason` (one
  line) → the request with `id`, `status: pending` and `approval.url`.
- **approval_status** · read-only · `id` → the request and its status.
- **ack_approval_notice** · writes · `request_id` → acknowledges the notice in its original
  role and identity. Safe to repeat after reconnecting.
- **list_approvals** · read-only · `hours?` (1 to 168, default 24) → every request of that window,
  newest first, any status, each with `url`.
