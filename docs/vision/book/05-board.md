# 5. Layer: Board

## What it is for

The Board is the brain's **working memory**: what is being done now. A project has one Board. It
holds goals, their tasks, and the documents attached to goals. When a goal closes, its Board items
are cleared; what is worth keeping becomes lessons in the Inbox. Workers (the Builder, the
Reviewer, the Product owner) work here under their identity, and the Coach (a Keeper) debriefs each
finished goal (`recipe:goal-debrief`).

**Keeper jobs (D60, D65).** Each brain has a built-in **Keepers** project. Five new Inbox items
queue a job there for the Secretary, at most once a day (D72); items kept in Long-term memory, or a finished goal, queue
one for the Librarian (and the Coach debriefs the goal); each Keeper's schedule queues its
regular job. The person picks each Keeper's mode on the Schedules page: Ask me (each job waits
for their Approve), On its own, or Off. You take ready jobs like any task (`recipe:keeper-jobs`),
or from the hourly routine (`recipe:heartbeat`). Only the person archives a done goal or sends
it to Long-term memory, from the goal's card.

**Keeper schedules (D81).** `list_keeper_schedules` shows each Keeper as the Schedules page does:
its mode, schedule, last run and next run. You cannot change a Keeper yourself. When the person
asks for a change, `propose_keeper_change` stores it and changes nothing; it applies only when
the person approves it on sky-brain's page (`recipe:change-keeper-schedule`).

## How to use it

A **project** holds **goals**. A goal holds **tasks**, which may depend on each other. The board
is the brain's working memory: what is being done now.

- A goal you propose is a **draft**. None of its tasks can be taken until the **person approves
  the goal**. Only goals the person approved ever run.
- `next_task` returns a task whose goal is approved, whose text is what the person approved, and
  whose dependencies are done.
- `claim_task` gives you a **10-minute lease** and a `claim_seq`. Keep the `claim_seq`. Renew
  before 10 minutes pass if you are still working. A lease that runs out sends the task back to
  ready, and a late report is refused.
- End every claim with `report_task` (done or failed) or `release_task` (give it back without
  counting an attempt). Never leave a claim to expire on purpose.
- `done` needs **proof**: gates you ran, a commit, a PR URL, or a summary of what changed.
- **Identity** (D75): pass `identity` on `propose_goal` for the part of the person's life the work
  belongs to (code and the job: `work`; see whoami's identities). The goal keeps it and the card
  shows it. `claim_task` under another identity than the goal's is refused (`not_found`, D80);
  without one, the task is recorded under the goal's. An app bound to an
  identity works under it without naming it.
- **Projects belong to an identity** (D80): Kid 1 belongs to Parent, Sky brain to Work. Under an
  identity you see only its projects and goals and shared ones; another identity's are
  `not_found`, as if absent. Pass the same `identity` on `list_projects`, `list_goals`,
  `get_goal`, `next_task` and `claim_task`. A goal proposed in a project takes the project's
  identity. Only the person moves a project to another identity.

## Planning a goal

Write the goal's `body` as "what done looks like", in plain words. Split it into tasks that each
fit in one sitting. Use `depends_on` (index of an earlier task in the same call, or an existing
task id) for order, and `files` for the exact paths a task touches, so two tasks on the same files
never run at once on one branch. List files, not whole folders: a folder locks every file under
it. When you claim, pass `branch` (your git branch): tasks headed to different branches do not
block each other, because git merges them. A claim with no branch locks against every branch.

## Its APIs (generated)

- **list_projects** · read-only · `workspace_id?`, `identity?` → projects with ids and
  `identity_id`; under an identity, only its projects and shared ones.
- **create_project** · writes · `workspace_id` (from `whoami`), `name`, `identity?` → a new
  project, belonging to the identity you work under. Only where the person is an owner or editor;
  a taken name is 409.
- **rename_project** · writes · `project_id`, `name` → the project, renamed; its slug stays.
- **list_goals** · read-only · `project_id`, `identity?` → goals, newest first, with status and task counts.
- **get_goal** · read-only · `goal_id`, `identity?` → one goal with all its tasks and dependencies.
- **propose_goal** · writes · `project_id`, `title`, `body`; `executor?` (single, loop, team),
  `feature_id?`, `identity?` → a draft goal with its `identity_id`.
- **add_tasks** · writes · `goal_id`, `tasks[]` (title, body, `depends_on?`, `files?`, `lane?`,
  `max_attempts?`) → the new tasks. On an approved goal, new tasks wait for approval.
- **attach_document** · writes · `goal_id`, `entry_id` → attaches a captured document to the goal's
  card. Capture it first; its summary is what the card shows.
- **next_task** · read-only · `project_id`, `goal_id?`, `identity?` → `task` or `null`.
- **claim_task** · writes · `task_id`, `branch?`, `identity?` → the task (with the `identity_id` it is
  worked under), `claim_seq`, lease end, and the context packet.
- **renew_task** · writes · `task_id`, `claim_seq` → 10 more minutes.
- **release_task** · writes · `task_id`, `claim_seq` → back to ready, no attempt counted.
- **report_task** · writes · `task_id`, `claim_seq`, `outcome`; `proof` if done, `reason` if
  failed; `lessons?` (≤3, done only).
- **list_keeper_schedules** · read-only · `workspace_id?` → `time_zone`, `heartbeat_at` and each
  Keeper's `mode` (ask, auto, off), `schedule` and `schedule_text`, `paused`, `last_run_at`,
  `next_run_at` and the jobs waiting for the person.
- **propose_keeper_change** · writes · `keeper` (secretary, librarian, coach, consolidator),
  `workspace_id?` and at least one of `mode`, `schedule`, `paused` → a `proposal` with its `id` and
  a `title` that reads now → proposed. It changes nothing until the person approves an approval
  request with `{ kind: "keeper_change", id }`. A change that changes nothing is 409; a viewer
  is 403.

## Recipe: do the next ready task

1. `next_task { project_id }`. If `task: null`, tell the person nothing is ready and stop.
2. `claim_task { task_id, branch }`. Keep `claim_seq`. Read the context packet.
3. Work. Every ~8 minutes: `renew_task { task_id, claim_seq }`.
4. `report_task { outcome: "done", proof, lessons? }`, or `outcome: "failed", reason`.
   If you must stop without finishing: `release_task`.

## Recipe: plan a goal

1. `list_projects`, pick the project.
2. `list_goals { project_id }`: is there a goal for this already?
3. `propose_goal { project_id, title, body, identity }`.
4. `add_tasks { goal_id, tasks }`.
5. `request_approval { items: [{ kind: "goal", id: goal_id }], reason }` and give the person the
   link.
