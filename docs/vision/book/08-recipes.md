# 8. Recipes

Whole sequences for common jobs. Each step is one call. Each recipe is also served as an MCP
prompt with the same name, where the client supports prompts.

## session-start: start a session in this brain
1. `book`, then `recipe:pick-role` when the app is not bound to a role
2. "Continue X" or "where were we": `recipe:resume-work`. Otherwise `context { q: "<the person's
   request>" }`, or open the layer chapter that fits
3. Follow the recipe it finds, or read the chapter.
4. If the request is real work, not a quick answer: `recipe:track-work`.

## resume-work: continue where another session stopped (D83)
Any app can pick up any other app's work: Claude yesterday, Codex today.
1. `resume { project: "<the project's name>" }` (or `project_id`; with neither, the project with
   the newest activity). Show the person its `text`, or a short version of it.
2. If `health` in the answer has an alert (a stopped heartbeat, Keeper jobs nobody picks up), tell
   the person first.
3. Do the `next_action` unless the person picks something else: claim its task with `claim_task`,
   or ask for the approval it names. A handoff is what the last session believed; check it
   against the Board before you act on it.
4. When you stop: `recipe:handoff`.

## handoff: leave the work for the next session (D83)
Before you end a session that did real work, even if it is unfinished:
1. `handoff { project_id, goal_id?, summary, done, in_progress, blocked, decisions, next, refs,
   branch? }`. `next` is one concrete step. `refs` are the evidence: PR links, commits,
   `entry:`, `goal:` and `task:` ids.
2. It needs no approval and is never edited; the next handoff supersedes it. A decision that should
   last still goes through `capture { kind: "decision" }` and the person's approval.
3. Report or release any task you still hold; a handoff does not end a claim.

## daily-briefing: the person's day across projects (D85)
1. `briefing { days: 1 }`: priorities first, then each project that moved or waits for the person.
2. Show its `text` or a short version: lead with the priorities and the approvals they owe.
3. Do not act on a priority without the person; offer the step (a link, a claim, a recipe).

## check-health: what needs attention (D82)
1. `health {}`: five areas (agents, projects, approvals, memory, knowledge), each ok, warn or
   alert, with findings and refs.
2. Tell the person the alerts first, then the warnings that are theirs to act on (drafts and
   approvals waiting, old proposals). Offer the fix you can do (for example `recipe:sort-long-term`
   for duplicates), never do a person-only step.

## track-work: put the work of this session on the Board
For work that takes more than one answer: a change, a document, research, a plan. Skip it for a
question you can answer now. The brain holds the whole work, from plan to lessons, not just a
record made at the end.
1. `list_projects`, and pick the project this work belongs to (one repository or one area of the
   person's life is one project). If none fits, ask the person which to use; do not guess.
2. `list_goals { project_id }`: if a goal already covers this work, use it and `add_tasks` for what
   is missing.
3. Otherwise `propose_goal { project_id, title, body: "what done looks like", identity }` (the
   identity the work belongs to: code and the job are `work`), then
   `add_tasks { goal_id, tasks }` with `depends_on` and exact `files` (not whole folders).
4. Keep the plan or spec in the brain: `capture { kind: "decision" or "fact", title, body,
   summary }`, then `attach_document { goal_id, entry_id }`. Update it the same way when the plan
   changes.
5. `request_approval { items: [{ kind: "goal", id }] }`, and in the same reply send the person the
   link, what it approves and that it expires in 60 minutes. Keep working on what they asked
   for: the board records the work, it does not hold it up.
   Check `approval_status { id }` at natural steps, not on a timer: before you claim each task
   and after you report one. No id at hand (a new chat)? `list_approvals` finds it (D74). `claim_task` is refused while the goal is a draft, so nothing runs
   unapproved. Expired before they answered: ask again with a new link.
6. As you work, take each task from the board: `claim_task { task_id, branch }` **before** you start it (or
   `next_task` to find it), `renew_task` while it runs, and `report_task { outcome: "done", proof,
   lessons? }` as soon as it is done. Never do all the work first and report every task at the
   end: the board is how the person sees progress. A task you cannot do is `failed` with a reason.
7. When the last task is done, tell the person, with the PR or result and the goal's link. Lessons
   are how the next session learns from this one.

## next-task: do the next ready task
1. `next_task { project_id }` (stop if `null`)
2. `claim_task { task_id, branch }`, keep `claim_seq`, read the context packet
3. `renew_task` every ~8 minutes while working
4. `report_task { outcome: "done", proof, lessons? }`, or `failed` with `reason`

## answer-from-memory: answer "what do I know / what did we decide about X"
1. `search { q: "X" }` (add `kind: "decision"` for decisions)
2. `search` again with a synonym if empty
3. `get` the best approved entry
4. Answer, citing the entry and its status

## save-decision: keep a decision the person just made
1. `decisions { q: "<topic>" }` for an older one and its state
2. `capture { kind: "decision", ..., refs: [<older id>] }`
3. `request_approval { items: [{ kind: "entry", id, revises: <older id> }] }` when it changes the
   older decision (`contradicts` when both cannot hold): the person's yes records that the new one
   replaces it (D84)

## what-we-believe: current decisions and why they changed (D84)
1. `decisions { q: "<topic>" }`: each decision is current, replaced (by which, and why),
   contradicted, expired or proposed
2. Answer with the current ones; for "why did we change", quote the replacing decision's reason
3. A link you notice (one decision depends on or confirms another, or holds only until a date):
   `relate { entry_id, relation, target_id | until, reason }`. It is proposed until the person
   approves it; say so

## plan-goal: turn a request into a goal with tasks
1. `list_projects`, then `list_goals { project_id }` to avoid a duplicate
2. `propose_goal { project_id, title, body }`
3. `add_tasks { goal_id, tasks }` with `depends_on` and `files`
4. `request_approval { items: [{ kind: "goal", id }] }`, show the link

## goal-document: write a document for a goal
1. `capture { kind: "fact" or "decision", title, body, summary }` (the summary shows on the card)
2. `attach_document { goal_id, entry_id }`

## cannot-do: a task you hold cannot be done
1. `report_task { outcome: "failed", reason }`: never `release_task`, which puts it back as ready
2. Only then `add_tasks` for what is missing, on the same goal

## check-inbox: go through the Inbox and find contradictions
1. `search { layer: "short" }` with no `q`: the Inbox's newest entries
2. For each entry, `context { q: "<its topic>" }` to see Self-memory, the Long-term memory and the rules
3. Where a proposed entry disagrees with an approved one, `capture { kind: "observation", refs: [both ids] }`
4. Tell the person which side is approved

## end-of-task-lessons: close a task and teach the next one
1. `report_task { outcome: "done", proof, lessons: [≤3, each with a summary] }`
2. If a lesson is about how to use sky-brain itself: `propose_book_page { kind: "note", ... }`
   (when that tool exists)

## pick-role: offer the identity and agent menu (D55)
1. `whoami`: read `menu`. Each identity lists its Workers; Keepers have no identity and see every identity.
2. If `menu.suggested` is set, the app is bound: load that role and skip the menu.
3. Otherwise show the person a short menu (each identity with its Workers, then the Keepers), mark the
   one that fits their request, and let them pick or name another.
4. `role { slug }` for the pick: follow its instructions and skills; pass the identity on memory calls,
   `propose_goal` and `claim_task` (D75).
5. Pass `role: "<slug>"` on every write (capture, comment, propose_goal, claim_task, report_task...),
   so it is signed as that role (D69). A role adds no rights.
6. The person may say "be the Librarian" at any time: `role` again, then sign with the new role.

## keeper-jobs: do the Keepers' waiting jobs (D60, D65)
Five new Inbox items (or one waiting a day) queue a Secretary job, at most one a day (D72); items the person keeps in
Long-term memory queue a Librarian job; a goal whose last task is done queues the Coach's debrief
and the Librarian's filing; and each Keeper's schedule queues its regular job. The jobs wait on the
Board in the brain's **Keepers** project. Each Keeper has a mode the person picks on the
Schedules page: **Ask me** (a job waits for their Approve there), **On its own** (a job is ready
at once) or **Off**. Run this recipe when the person asks; their scheduled routine runs `heartbeat` a few times a day.
1. `list_projects`, and take the project with slug `keepers` (none: nothing has been queued yet)
2. `next_task { project_id }` (stop if `null`), then `claim_task { task_id }`
3. Do what the job says: its body names the recipe (`triage-inbox`, `sort-long-term`,
   `file-goal`, `goal-debrief`, `coach-instructions` or `consolidate`) and the role to load with
   `role`. What you capture while you hold the job does not queue another one.
4. `report_task { outcome: "done", proof: { summary: "<approval id or what you found>" } }`, and
   give the person any approval link. Then back to step 2.
Pitfall: a job waiting for the person's Approve is not yours to start; never ask to approve it.

## heartbeat: the check-in (D65, D68)
The person's scheduled routine runs this four times a day (03:05, 08:05, 13:05, 18:05). sky-brain never starts anything itself.
1. `keeper_heartbeat {}`: it queues what is due and returns `ready` jobs and the Keepers
   `keepers_project_id`.
2. For each job in `ready`: `claim_task { task_id }`, follow `keeper-jobs` step 3 and 4.
3. Nothing ready: stop. `waiting_for_you` jobs wait for the person on the Schedules page.

## change-keeper-schedule: ask the person to change when a Keeper runs (D81)
Only the person changes a Keeper. You read its settings and propose; their yes applies it.
1. `list_keeper_schedules {}`: each Keeper's `mode` (ask: Ask me, auto: On its own, off),
   `schedule_text`, `paused`, `last_run_at`, `next_run_at`, and the brain's `time_zone`.
2. `propose_keeper_change { keeper, mode?, schedule?, paused? }` with only what should change. A
   schedule is all four fields: `{ kind: "none" | "hourly" | "daily" | "weekly", every_hours,
   at: "HH:MM", days }`, in the brain's time zone (days 0 is Sunday).
3. `request_approval { items: [{ kind: "keeper_change", id }], reason }`, and in the same reply
   send the person the link and the proposal's `title` (now → proposed). It expires in 60 minutes.
4. Say it is changed only after `approval_status { id }` reads `approved`; then
   `list_keeper_schedules` shows the new settings.
Pitfall: never say the Keeper is changed before the person's yes. If they change it on the
Schedules page first, the request is superseded: propose again from the new settings.

## triage-inbox: the Secretary goes through the Inbox
1. `role { slug: "secretary" }` (if the person has that role)
2. `search { layer: "short" }` with no `q`: the newest Inbox items
3. For each item, `context { q: "<its topic>" }`. Use the identity it was captured under as the first
   clue for where it belongs.
4. Pick a `memory_type` (episodic, semantic, procedural) and a route: a part of Long-term
   memory (`save_to`), a project's Board (`propose_goal` or `add_tasks`), a Self-memory
   suggestion, or let it fade (leave it out).
5. One `request_approval` with an item per entry, each with `save_to` and `memory_type`, and give
   the person the link. Skipped items stay in the Inbox and fade. Items the person already
   approved in the Inbox can be routed the same way: `save_to` on an approved entry asks to keep
   it in that part too.

## sort-long-term: the Librarian keeps Long-term memory in order
1. `role { slug: "librarian" }`
2. `search { layer: "long" }` with no `q`, a page at a time; `get` what needs a closer look
3. An entry with no type or the wrong one: an item `{ kind: "entry", id, memory_type }` in one
   `request_approval` (it works on approved entries too; a yes is the person's new version).
4. Duplicates, stale entries and missing links: `capture { kind: "observation", refs: [ids] }`
   with the merge, archive or link you propose. Never delete.
5. Lessons the Coach proposed, once approved: one `request_approval` with an item
   `{ kind: "entry", id, save_to: <part of Long-term memory> }` per lesson. They are approved
   already, so a yes keeps them in that part; a no leaves them in the Inbox.

## file-goal: the Librarian files a done goal in Long-term memory
The person pressed "Send to long-term memory" on a done goal; the job names the goal.
1. `role { slug: "librarian" }`
2. `get_goal { goal_id }`: its tasks, proof, documents and lessons
3. `list_memories`: the parts of the person's Long-term memory, to pick the one it belongs in
4. `capture { kind: "fact", memory_type: "episodic", title: "<goal title>: what was done",
   body, summary, questions, refs: ["goal:<id>", PR links] }`: what was done, what was decided and
   what was learned, in a few paragraphs. A decision worth its own entry: a second capture, kind
   `decision`, `memory_type: "semantic"`.
5. One `request_approval` with an item per entry, each with `save_to` (the part) and
   `memory_type`, and give the person the link.
6. Once the person kept the summary, ask to archive the goal: `recipe:archive-done-goals`. Put
   every done goal that is filed and still on the Board in that one request, not one per goal.

## archive-done-goals: the Librarian asks once to clear done goals off the Board (D73)
Only the person archives. You ask once, with every goal in one request.
1. `role { slug: "librarian" }`
2. `list_projects`, then `list_goals { project_id }` for each project but `keepers`: take the
   approved goals whose tasks are all done and that are not archived.
3. Keep only goals already filed in Long-term memory: `search { q: "<goal title>", layer: "long" }`
   finds its approved summary (a `goal:<id>` ref). A goal not filed yet: run `file-goal` first.
4. One `request_approval { items: [{ kind: "goal", id, archive: true }, ...], reason: "Archive N
   done goals; each is filed in Long-term memory" }`, up to 20 goals (more: a second request
   after the first is answered). Give the person the link.
5. Their yes archives each goal they left ticked (it leaves the Board; Unarchive brings it back);
   a no leaves it on the Board as it is.
Pitfall: a goal with work left, a draft, a Keeper's own goal or one already archived is refused
(409). A goal that changes before the person answers blocks the request; ask again.

## goal-debrief: the Coach looks back on a finished goal
Run it in the same session as the report of the goal's last task.
1. `role { slug: "coach" }` if the person has it
2. `get_goal { goal_id }`: every task, its proof, failures and reports
3. Debrief successes too, with four questions: what was meant, what happened, why, what next. A
   gap in the plan itself is a lesson about planning, not about a Worker.
4. At most 2 lessons per Worker (zero is fine), each worded "when X, do Y" and backed by outside
   evidence: a failed or redone task, a rejection with its reason, a comment, a test.
   `capture { kind, title, body, summary, memory_type: "procedural", for_agent: "<that Worker's
   slug>", topic: "lesson", refs: [task ids] }` for know-how; facts and decisions as `semantic`,
   untagged. A lesson with only your own reflection behind it says "self-reported" in its body.
5. `request_approval` with the lessons; once approved they are that Worker's skills.

## coach-instructions: the Coach proposes better instructions (weekly)
1. `role { slug: "coach" }`
2. For each agent: `agent_performance {}` gives its failed, redone and expired tasks, rejected
   proposals and whether failures dropped after its newest lesson; then `search { q: "<its slug>" }`
   and gather the rest of the outside signals: its proposals
   the person rejected (with the reasons), its tasks that failed or were redone, and the person's
   comments. Do not use the approval rate: people approve most of what they see.
3. A change needs at least 2 independent signals (one incident makes a lesson, not a change), and
   an agent with a change still being checked gets none. Then one entry: `capture { kind:
   "hypothesis", memory_type: "procedural", for_agent: "<slug>", title: "Instruction change:
   ...", body: "Old line: ... New line: ... Evidence: <ids> Expected effect: ...", refs: [ids] }`.
   A few lines, never a rewrite. Approving it is the change; you never edit instructions, and
   never your own.
4. Check the change after the agent's 5th, 10th and 20th task under it. Propose the rollback (the
   same way) only if redone or failed tasks clearly rose; five tasks alone cannot show it helped.
   If the person says the change made things worse, propose the rollback at once. After 20 tasks
   with no rollback, the agent may get its next change.

## consolidate: the Consolidator's nightly run
1. `role { slug: "consolidator" }`: it returns `last_write_at`, when you last wrote (D76)
2. `search { layer: "short", since: <last_write_at>, limit: 30 }` (no `since` on a first run):
   only what came in since your last Digest. Then `context` on each topic.
3. A semantic entry only when 3 or more independent episodes agree (copies of one source count
   once); a lesson seen twice becomes one procedural entry for its agent; a contradiction with an
   approved entry becomes a "still true?" observation with both ids.
4. Copy every `entry:<id>` ref exactly from search or get: a ref that names no entry is refused
   (`unknown_ref`).
5. Keep every episode. Send it all as one `request_approval` of at most 10 items: the Digest.
   Nothing new or nothing that passes the bar: no request; report the job done with a summary.
