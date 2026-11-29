# 8. Recipes

Whole sequences for common jobs. Each step is one call. Each recipe is also served as an MCP
prompt with the same name, where the client supports prompts.

## session-start: start a session in this brain
1. `book`
2. `context { q: "<the person's request>" }`, or open the layer chapter that fits
3. Follow the recipe it finds, or read the chapter.
4. If the request is real work, not a quick answer: `recipe:track-work`.

## track-work: put the work of this session on the Board
For work that takes more than one answer: a change, a document, research, a plan. Skip it for a
question you can answer now. The brain holds the whole work, from plan to lessons, not just a
record made at the end.
1. `list_projects`, and pick the project this work belongs to (one repository or one area of the
   person's life is one project). If none fits, ask the person which to use; do not guess.
2. `list_goals { project_id }`: if a goal already covers this work, use it and `add_tasks` for what
   is missing.
3. Otherwise `propose_goal { project_id, title, body: "what done looks like" }`, then
   `add_tasks { goal_id, tasks }` with `depends_on` and exact `files` (not whole folders).
4. Keep the plan or spec in the brain: `capture { kind: "decision" or "fact", title, body,
   summary }`, then `attach_document { goal_id, entry_id }`. Update it the same way when the plan
   changes.
5. `request_approval { items: [{ kind: "goal", id }] }`, and in the same reply send the person the
   link, what it approves and that it expires in 60 minutes. Keep working on what they asked
   for: the board records the work, it does not hold it up.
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
1. `search { q: "<topic>", kind: "decision" }` for an older one
2. `capture { kind: "decision", ..., refs: [<older id>] }`
3. `request_approval { items: [{ kind: "entry", id }] }` if the person wants it kept now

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
