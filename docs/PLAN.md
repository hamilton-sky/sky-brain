# sky-brain: the plan

_Written 2026-11-01. This is a living document: when the code changes what it describes,
update it in the same commit._

**What is built (15 Nov 2026):** the [README](../README.md#the-contract) holds the goal, the
built/partly built table and the build order; this plan explains how the built parts work. Built:
sign-in (§ 9), the MCP endpoint with `whoami` and the task board tools (§ 8), the device flow and
run tokens as an API (no approval page yet), the Vercel deploy (§ 12), the schema of § 5 and the
write guards. **Not built yet:** the entries API, the entry MCP tools of § 8 and the
`context` packet (§ 7). Sections that describe them are the contract for that work.

**Next:** the memory, in the order of D21 ([vision/BUILD-PLAN.md](vision/BUILD-PLAN.md)):
extend the `entries` table (kind and trust level as two fields, D22; evidence, validity dates, a
tier) and add `entry_versions`, `links`, `episodes`, `uses` and `intentions`; Stewards (Curator,
Consolidator, Archivist, Auditor) that run in the person's own model and only propose; and the
Gatekeeper as server code checking every write. sky-brain calls no LLM except for embeddings.
The order and the trust model are decided; the rest of the design is a proposal until its step
is built, and this plan changes with the code.

## 1. What it is

sky-brain is a shared brain for people and AI agents. It is one place in the cloud where
people, Claude, Codex, claude.ai and Pathly read and write the same knowledge.

Three ideas carry it:

1. **Context, not execution.** sky-brain stores and serves knowledge. It never runs an agent,
   never holds a code checkout, and never sends a command to any machine. Agents run where the
   code is and connect to sky-brain to read and write.
2. **Typed knowledge that stays true.** Every entry has a kind (rule, decision, claim,
   question, answer, artifact, lesson, note) and a status. A decision ends only when a newer
   one supersedes it. Unconfirmed claims expire. Nothing is edited in place after approval.
3. **People hold the top authority.** Agents propose. People approve, reject and write rules.

It is the blackboard idea from Pathly, lifted out of the local app so every tool and every
device can reach it.

## 2. Who uses it, and how they get in

| Who | Where | How they get in |
|---|---|---|
| You and your team | Browser, phone | Sign in with Perminister |
| claude.ai (web, desktop, phone app) | Anthropic's servers | Custom connector, OAuth 2.1 |
| Claude Code, Codex CLI (interactive) | Laptop or cloud session | MCP over HTTPS, OAuth or device token |
| Headless agents (Pathly runs, `claude -p`, `codex exec`) | Wherever the code is | Short-lived run token |
| Pathly | Laptop | REST, through its fragments |

## 3. Architecture

```
 Browser / phone ───── Perminister sign-in (cookie) ──┐
 claude.ai connector ─ OAuth 2.1 (CIMD + PKCE) ───────┤
 Claude Code / Codex ─ MCP + OAuth or device token ───┼──▶  sky-brain on Vercel (one origin, D16)
 Pathly runs ───────── REST + run token ──────────────┘       ├─ /api/v1     REST API
                                                              ├─ /mcp        MCP (streamable HTTP)
                                                              ├─ /api/auth   Better Auth (Perminister, OAuth server)
                                                              ├─ /           web app (React build)
                                                              └─▶ Nanogres Postgres
```

One Node service serves the API, the MCP endpoint, the auth routes and the web app from one
origin. One origin means no cross-site cookies and no wide CORS. Layer 2 adds a websocket
route for live editing to the same service.

**What stays out of sky-brain:** running agents, code checkouts, build and test gates, FSM
state, run events and cost telemetry. Those belong to Pathly, next to the code, because gates
need the code. The goals and task DAG with its claims moved in (D20): sky-brain is the one lock,
and it is pull-only. Workers ask for ready tasks and claim them; sky-brain never contacts a
machine.

## 4. Scopes

Three levels, like Pathly's boards:

- **Workspace** (the "global" scope): rules and decisions for everything you do.
- **Project**: one codebase or product. Identified by its normalized git remote when it has one,
  so every machine finds the same project.
- **Feature**: one piece of work inside a project.

An agent reads down the chain (feature + project + workspace) and writes mostly to the feature
and project. Agents never write to the workspace scope.

## 5. Data model (Layer 1)

Better Auth owns its own tables (users, sessions, accounts, OAuth clients and tokens, JWKS).
sky-brain adds:

| Table | Columns (short) |
|---|---|
| `workspaces` | id, name, created_at |
| `members` | workspace_id, user_id, role (`owner` \| `editor` \| `viewer`) |
| `invites` | workspace_id, email, role, invited_by, accepted_at |
| `projects` | id, workspace_id, slug, name, git_remote (normalized, unique per workspace) |
| `features` | id, project_id, slug, name, archived_at |
| `memories` | id, workspace_id, layer (`core` \| `long` \| `short` \| `working`), name, is_default. One `core` (About me) per workspace |
| `entries` | see below |
| `entry_versions` | every version of an entry's text, kind and summary. Append-only |
| `audit_log` | seq, workspace_id, actor, action, target_id, at, details. Append-only. |
| `devices` | id, user_id, name, created_at, last_seen_at, revoked_at, secret_hash (the `sbd_` device token's SHA-256) |
| `device_codes` | the device flow (RFC 8628): device_code_hash, user_code, client_name, expires_at, interval, approved_by, device_id, issued_at |
| `run_tokens` | token_hash, device_id, workspace_id, project_id, role, verbs, expires_at (at most 30 minutes) |
| `goals` | id, workspace_id, project_id, feature_id, title, body, executor, status (`draft` \| `approved` \| `cancelled`), assignee, approved_by, approved_at, quarantined_because, author_kind, author, on_behalf_of |
| `tasks` | id, goal_id, title, body, lane, files, context_refs, position, status (`pending` \| `in_progress` \| `done` \| `failed` \| `blocked`), attempts, max_attempts, holder, lease_expires_at, claim_seq, text_hash, approved_hash, proof, fail_reason |
| `task_deps` | task_id, depends_on_id (the DAG; no cycles, same goal) |
| `task_events` | task_id, kind (`created` \| `claimed` \| `renewed` \| `released` \| `done` \| `failed` \| `reclaimed`), actor, device_id, claim_seq, at. Append-only. |
| `person_settings` | user_id, language (one of the offered languages, or null), updated_at (D78) |

### `entries` (memory core, BUILD-PLAN step 1)

The full design is [vision/schema/MEMORY-SCHEMA.md](vision/schema/MEMORY-SCHEMA.md); this is the thin
part that is built.

| Column | Meaning |
|---|---|
| `id`, `seq` | uuid; `seq` moves on every insert and change, a "what changed since" cursor |
| `workspace_id`, `memory_id`, `layer` | the memory it lives in, for life; `layer` is a copy of the memory's, held by a composite foreign key |
| `kind` | `fact`, `decision`, `hypothesis`, `observation` (needs a ref as evidence), `external` (D22) |
| `topic` | optional: `rule`, `question`, `answer`, `lesson`, `note`, `artifact` |
| `memory_type` | optional (D53, D56): `episodic` (what happened), `semantic` (what is true), `procedural` (how to do it); null is "not sorted yet". Versioned with the text |
| `for_agent` | optional (D54, D56): the profile slug a procedural entry is a skill of; only with `memory_type` procedural |
| `trust` | `quarantined`, `proposed`, `approved`, `rejected` (D22) |
| `version`, `title`, `body`, `summary`, `summary_source`, `questions`, `refs` | the current version; every version is also in `entry_versions` |
| `author_kind`, `author`, `on_behalf_of`, `source` | who wrote it; `source` is `human`, `agent`, `web` or `import` |
| `quarantined_because` | why the text is held (`web_source` or a quarantine pattern), or null |
| `expires_at` | Inbox (short) entries only: 30 days after capture they leave agents' default search |
| `search` | generated: title (A), summary and questions (B), body (C), `simple` config with `sb_norm` for Hebrew |

Database guards (migration 0008): an entry never moves or changes author; its text changes only
together with a new `entry_versions` row; `entry_versions` is append-only (a workspace delete still
cascades); an agent-written row can never sit in About me; web or imported text must be kind
`external`. Each workspace gets About me, a default Inbox and a first part of
Long-term memory named "Long-term memory" at its first sign-in (and by migration for older ones;
D71 renamed the old default "Notebook").

`audit_log.workspace_id` has no foreign key, so audit rows outlive a deleted workspace. A
database trigger refuses `UPDATE`, `DELETE` and `TRUNCATE` on `audit_log`.

## 6. Trust rules

Built for the memory core (step 1), on the server and with tests for the allowed and refused case:

| Who | Writes into | Lands as | Can also |
|---|---|---|---|
| An agent | an Inbox only (the default one, or one named) | `proposed`; a summary is required | read `proposed` and `approved` entries |
| A person (owner or editor) | any memory they can see | `approved`; a fallback summary if none is sent | approve, reject, write a new version |
| The owner, in person | About me | `approved` | |
| A viewer | nothing | | read |

On top of the table:

- About me is the owner's alone: other members of the workspace never see it.
- Nothing is edited in place. A person's change is a new version; the old ones stay readable.
- Only a person approves, rejects or revises, or changes a kind (hard rule 3, D22).
- An agent sets `memory_type` (and `for_agent`) only on its own capture or lessons; after that only
  a person changes it (D54, D56). A person's version that changes only the type or the skill tag
  keeps the entry's trust: sorting is not vetting the text.
- Web-sourced text, and text that reads like instructions to an agent ("ignore previous",
  tool-call syntax, imperative orders to the reader), lands as `quarantined`. Agents never read
  quarantined or rejected entries; a person releases one by approving it.
- Every write is scanned for secrets (API keys, private keys, tokens, `.env` lines) in the title,
  body, summary, questions and refs. A hit rejects the write.
- Inbox entries fade from agents' search after 30 days; a person still finds them.

## 7. How agents use it

**Before work**, the agent claims a task, and `claim_task` returns a `context` packet with it
(thin step 2). The packet is built from the task's title and body, budgeted to 6,000 characters:

0. How you work here (D56): up to 5 approved procedural entries outside Self-memory and the
   rules: the agent's own profile's skills (`for_agent` = its slug) first, then untagged ones;
   never another profile's skills.
1. Self-memory (About me): approved entries of the person's About me (only the workspace owner
   gets them).
2. Rules in force: approved entries with topic `rule`, outside About me.
3. Relevant to this task: up to 4 entries found by hybrid search on the task text (words and,
   when embeddings are on, meaning, fused by RRF; D47), approved or
   proposed (labelled "proposed, unverified"); never quarantined, rejected or faded ones.
4. Not known: what the brain could not find, for example that nothing matched, or that a
   decision shown is only proposed.

The text rendering sits between `<sky-brain-context>` and `</sky-brain-context>`. Each entry is
one line of quoted data with its topic or kind, trust, author, source, date and id; newlines and
fence tags inside stored text are flattened, so stored text cannot leave the fence. When the
budget runs out, whole entries are dropped from Relevant first, then Rules, then How you work
here. The agent uses `get`
with an id for the full text. Open questions and decisions in force as their own sections come
later (step 4).

**During work**, it calls `ask` to post a question. It can carry on, or check back later.

**After work**, `report_task` with outcome `done` may carry up to 3 `lessons` (kind, title,
body, summary). Each is captured into the default Inbox of the task's workspace with topic
`lesson` and a ref `task:<id>`, in the same transaction as the report: an agent's lessons are
proposed until the person approves them, and a lesson is `procedural` memory unless it says
another `memory_type`. A lesson that is refused (a secret, no summary)
refuses the whole report. A repeated `done` adds no lessons. Other things it learned go in with
`capture`.

## 8. MCP tools and REST API (Layer 1)

The memory tools are built (step 1). The `context` packet on `claim_task` and lessons on
`report_task` are built (thin step 2); the Digest is not yet.

| MCP tool | REST | Does |
|---|---|---|
| `capture` | `POST /api/v1/entries` | save into an Inbox (or a named memory, for people) with kind, title, body, summary, questions, refs; an agent's `entry:<id>` ref must name an entry in the same brain (D76, 400 `unknown_ref`) |
| `search` | `GET /api/v1/entries?q=&layer=` | hybrid search (D47): words (any may match) and, when embeddings are on, the entry vectors nearest to `q`, fused by RRF; returns summaries, not bodies, and `match` (`hybrid`, or `words` with the reason: `embeddings_off` or the provider's error); `layer` (core, long, short) narrows it to one layer; `since` keeps only entries created after a time (D76); a kept copy hides its Inbox original (D76) |
| `context` | `GET /api/v1/entries/context?q=&type=` | the fenced context packet for a free question, across every layer: the caller's skills, Self-memory, approved rules, relevant entries (optionally of one memory `type`), what is not known |
| `get` | `GET /api/v1/entries/:id` | one entry with its body, every version and the person's comments |
| `list_memories` | `GET /api/v1/memories` | About me, parts of Long-term memory, Inboxes |
| `book` | none (built-in text) | the book of this brain (D37, D38): no id gives the contents with a live "Your brain now"; an id gives a chapter, or the chapter that documents a tool |

Every MCP tool's description ends with "Use when" and, where there is one, "Pitfalls"
(`apps/server/src/mcp/tool-guides.ts`), and `initialize` returns server instructions of at most 512
characters, built-in text only (`serverInstructions` in `book-tool.ts`). The chapters are served
from `book-chapters.ts`, generated from `docs/vision/book/` by `pnpm book:gen`; a test fails when
it is stale. The person reads the same book on the web app's Book page (`/book`,
`/book/<chapter>`, a sidebar link, D46), through `GET /api/v1/book` and `GET /api/v1/book/:id`
(signed in; "Your brain now" is filled through the caller's own routes, so it shows only their
workspaces). The page's markdown renderer reads tables too.

People only: `POST /api/v1/memories` (a new Inbox or part of Long-term memory), `POST /api/v1/entries/:id/versions`,
`/approve` and `/reject`. Run tokens have no verb for these routes, so a device cannot reach them
yet; MCP clients can.

`/mcp` serves MCP over streamable HTTP (`createMcpHandler`, `legacy: "stateless"`, so 2025-era
clients work too); today it has `whoami`, the connection check, and the task board tools below. An MCP caller is the
agent `mcp/<client host>` acting for the token's subject, across all of that person's workspaces.

**Agent profiles (D25 part 1, D26).** A person names the roles their agents play (Product owner,
Builder (was Doer), Reviewer, Librarian, or any other) on the web page's Agents tab, and picks which role each
connected app acts as. The binding is stored on the server (`agent_profiles`, `agent_bindings`,
keyed by the person and the token's `azp`), so an agent never chooses its own role (hard rule 2).
On every `/mcp` call the server looks the binding up; a bound app becomes the agent
`mcp/<client host>/<slug>` with a `profile` on its actor, so audit rows, task events, claims and
entry authors name the role with no other schema change. An unbound app is the Guest agent, as
before. `whoami` returns `agent: { agent_id, profile }`. Changing a binding takes effect at the
next call; a task claimed under the old role must be reported under it, so it waits for its lease.
Profiles give no extra rights yet: scopes, skills and triggers are D25 parts 2 to 4
([docs/vision/AGENTS.md](vision/AGENTS.md)).

People only, under `/api/v1/agents`: `GET /` (profiles and connected apps), `POST /profiles`
(`slug`, `display_name`, `kind` worker or steward, shown as Keeper), `DELETE /profiles/:id` (its bindings go with
it) and `POST /bind` (`client_id`, `profile_id` or null). A person sees and binds only their own
profiles and only apps they allowed on the consent page.
Agents presents Roles, Identities and Connected apps as searchable tabs. Disconnecting an app
removes that person's authorization for the selected OAuth client, across the brains it used.
A separate registration of the same app keeps its own connection. Reconnecting requires consent.
The Keepers page has searchable tabs for keeper settings and work waiting for approval. The Heartbeat tab shows the last check-in and setup instructions.

**Keepers and Workers (D53 to D55, D57).** `POST /profiles` also takes `template` (one of the
built-in templates in `packages/shared/src/agent-templates.ts`: Secretary, Librarian, Coach,
Consolidator, Builder, Reviewer, Product owner; the template sets the kind) and a Worker's
`hat_id` (a hat of a brain the person owns). `PATCH /profiles/:id { hat_id }` moves a Worker
between hats; a Keeper never has a hat (400 `keeper_no_hat`, and a database check).
`GET /profiles/:id/activity` returns what the agent is doing now (tasks in progress it holds),
how many of its proposals wait, and its skills (approved procedural entries with `for_agent` its
slug), from the person's own brains only. An agent's instructions are its template's lines plus
those skills. `whoami` returns `menu`: `identities` (each with its Workers), the Keepers, `no_identity`
(Workers under none), and `suggested` (the fixed role, or null); an app with roles sees only those. The
read-only MCP tool `role { slug }` loads one role's job, identity, instructions and skills (skills
fenced as quoted data); an app with roles may load only those. An app may hold several roles
(D69): `agent_bindings` is keyed by (person, app, profile), `POST /api/v1/agents/bind
{ client_id, profile_ids }` sets them (people only), and `GET /api/v1/agents` lists each app's
`profile_ids` (`profile_id` is its fixed role when it holds exactly one). Every MCP write tool takes
an optional `role`: the write is signed `mcp/<host>/<slug>` with that profile, checked against the
app's roles, or the person's own roles when the app has none (403-style tool error
`role_not_allowed` or `no_such_role` otherwise). One role is a fixed role that signs every write;
without `role`, an app with several signs as `mcp/<host>`. `whoami.agent.roles` lists them.
Keepers run in the person's model through book recipes (`pick-role`, `triage-inbox`,
`sort-long-term`, `file-goal`, `goal-debrief`, `coach-instructions`, `consolidate`,
`keeper-jobs`); the server runs none.

**Keeper jobs (D60).** The server wakes Keepers by queueing Board tasks, never by running them
(`packages/board/src/keepers/keeper-jobs.ts`). Each brain gets a built-in project (slug
`keepers`) the first time a job is queued, with one standing goal per Keeper ("Secretary: triage
the Inbox", "Librarian: file into Long-term memory"), created as a draft. The person approves it
once to turn that Keeper on; rejecting it turns the Keeper off and nothing more is queued. Jobs
are tasks with fixed, server-written text (lane = the Keeper, files = `sky-brain:inbox` or
`sky-brain:long-term`, so one runs at a time), pinned at insert while the goal is approved. A
capture into a `short` memory (REST, MCP or report lessons) queues "Triage the new Inbox items"
unless one is already pending or the writer is acting as a Keeper (bound to a Keeper role, or
holding a running Keepers job). An approval that keeps an entry in a `long` memory (`save_to`)
queues "File the entries just kept in Long-term memory". Queueing runs in a savepoint and never
fails the write that caused it. `POST /api/v1/goals/:id/send-to-long-term` (people only, every
task done, not a Keepers goal) queues the Librarian's `file-goal` job for that goal and approves
the Librarian's standing goal: the click is the person's approval. `POST /:id/archive` and
`/:id/unarchive` (people only) set and clear `goals.archived_at`; the board hides archived goals
behind "Show N archived" under Done. An agent may ask to archive done goals with goal items
`{ kind: "goal", id, archive: true }` in one approval request (D73): only an approved goal with
every task done, not archived and not a Keepers goal; the person's yes archives it, a no leaves it.

**Keeper modes and schedules (D65).** Each Keeper (Secretary, Librarian, Coach, Consolidator)
has a mode and a schedule per brain (`keeper_settings`; no row means the defaults: Ask me, with
Secretary daily 08:00, Librarian only when there is work, Coach Sundays 18:00, Consolidator daily
03:00). **Ask me** queues jobs unpinned, so each waits for the person's Approve on the Schedules
page; **On its own** pins them at insert (choosing it approves the Keeper's standing goal);
**Off** and **Paused** queue nothing; a rejected standing goal still means Off. Schedules are
presets (every N hours, daily, weekly, or only when there is work) in the person's time zone
(`keeper_heartbeats.time_zone`, set by the web page from the browser). Triggers: 5 new Inbox
items since the Secretary's last job (or one waiting 24 hours, seen at the heartbeat), and the
Secretary queues at most one job a day (D72: none while its last job is under 20 hours old, so one
Inbox card a day), items kept
in Long-term memory, and a goal whose last task is done outside the Keepers project (Coach
`goal-debrief` and Librarian `file-goal`). MCP captures go through the same hook as REST ones. An
Ask me job pushes "A Keeper is asking to run" to `/schedules`, at most 3 a day and none from
22:00 to 07:00. `POST /api/v1/keepers/heartbeat` (MCP `keeper_heartbeat`; agents and people who
can write the brain) records the check-in, queues each Keeper's newest due slot once (missed
slots collapse into one; a Keeper's first check-in looks back 12 hours), and returns the ready
jobs and how many wait for the person. The recommended routine runs four times a day, at 03:05,
08:05, 13:05 and 18:05 (D68); the Schedules page calls it stale after 10 hours. People
only: `POST /api/v1/keepers/:slug` (`mode`, `schedule`, `paused`), `POST /time-zone`,
`POST /jobs/:id/approve` (pins the job and approves the standing goal) and `POST /jobs/:id/skip`
(deletes a waiting job). `GET /api/v1/keepers` is the page view (MCP `list_keeper_schedules`).
Agents propose Keeper changes (D81): MCP `propose_keeper_change` (writers of the brain) stores a
`keeper_proposals` row and changes nothing; an approval item `{ kind: "keeper_change", id }`
is pinned to the proposal's status and the Keeper's settings, and the person's yes applies it
through the same code as `POST /api/v1/keepers/:slug` (On its own approves the standing goal). The Keepers project is not listed on the Board: the page (sidebar "Keepers",
`/schedules`) shows each Keeper's jobs and opens their list, because a standing goal never
finishes (D77). Every route answers 404 for a
brain the caller's person is not a member of.

**Health (D82).** `GET /api/v1/insights/health` (MCP `health`; read-only, any member, another brain
404, `workspace_id` defaults to the connection's brain) returns `level` and five indicators
(`agents`, `projects`, `approvals`, `memory`, `knowledge`), each `ok` / `warn` / `alert` with a
headline and up to 8 findings (`code`, `level`, `text`, `refs`). It flags a heartbeat that never
checked in or is over 12 hours old while a Keeper is on, Keeper jobs ready for 24 hours, failed
and blocked tasks, goals with no task activity for 14 days, drafts waiting 3 days, new tasks
waiting for approval, pending/expiring/expired approval requests, an Inbox backlog, old
proposals, fading Inbox items, duplicate titles, agent claims without refs, old hypotheses and
unanswered questions. Each area keeps its own visibility rules (D80 for projects). The code lives
in `packages/insights`, the top package, which composes findings that board, memory and
approvals compute.

**Handoffs and resume (D83).** MCP `handoff` (`POST /api/v1/insights/handoffs`; writers of the
project, people and agents) stores an append-only `handoffs` row: `summary`, `done`,
`in_progress`, `blocked`, `decisions` (up to 10 lines each), one `next` step, `refs`, `branch`,
`goal_id`. No approval; secrets 422; held text is withheld from agents. MCP `resume`
(`GET /api/v1/insights/resume?project=...`) returns the project's last handoffs, recently done,
in-progress, failed and ready tasks, what waits for the person, recent decisions, the health
findings that touch it, `next_action`, `evidence` and a fenced `text` briefing. Another brain or
a project behind the identity wall is 404.

**Decision history (D84).** `entry_relations` links entries: `replaces`, `contradicts`,
`depends_on`, `confirmed_by` (to another entry) or `valid_until` (to a date), with a `reason`. MCP
`relate` (`POST /api/v1/insights/relations`; writers) stores a person's relation approved and an
agent's proposed; `POST /api/v1/insights/relations/:id/decide` (`approve` | `reject`, people only)
decides it. Approving an approval item with `revises` / `contradicts` records that relation. MCP
`decisions` (`GET /api/v1/insights/decisions?q=`) returns each decision's state (`current`,
`replaced`, `contradicted`, `expired`, `proposed`) and why.

**Briefing and agent performance (D85).** MCP `briefing` (`GET /api/v1/insights/briefing?days=`)
returns priorities, per-project done / in progress / blocked / waiting for the person and the last
handoff, pending approvals, changed decisions, agent performance and a fenced `text`. MCP
`agent_performance` (`GET /api/v1/insights/agents?days=`) counts each agent's claimed, done,
failed, released, expired and redone tasks from task events, the person's approved / rejected /
undecided proposals, approved lessons and failures per claim before and after the newest lesson.
The web app shows a **Brain health** card above the Board (overall level, one chip per area, the
headline of each area that is not ok) and a **Briefing** page (`/briefing`: first things, each
area's findings with a link to the goal, approval or Keepers page, projects, the agents table).
Both only read; finding and priority text is the server's, in English.

**Identities (D30, D42, D44, D64).** A person is one self with several identities; they name the
identities of the brain they own (Parent, Husband, Engineer...) and bind a connected app to one.
People and agents see "identity" everywhere; the tables and columns keep the older name hat
(`hats`, `hat_bindings` keyed like `agent_bindings`, `hat_id`). A bound app's actor carries that
`hat`, it is recorded on every entry version it writes (`capture_hat_id`), and `whoami` returns
`identity` (null when unbound) and `identities`: only the bound one, or every identity of the
person's own brains so the agent can pick the one that fits the session, or ask. An identity
never grants a right. People only, under `/api/v1/agents/hats`: `GET /`,
`POST /` (`slug`, `name`, `description`, `color`), `DELETE /:id` (409 `hat_in_use` while a memory
belongs to it; its bindings and tags go with it) and `POST /bind` (`client_id`, `hat_id` or null).
Under an identity (bound, or named per call with the `identity` argument on `search`, `get`,
`list_memories`, `context`, `comment` and `capture`; `hat` is still accepted as its old name), an
agent reads only shared memories and the identity's own, and only About me entries that are
untagged or tagged with that identity. A bound app naming another identity gets 403
`identity_bound`; an unknown one 404 `no_such_identity`.

The REST API under `/api/v1` mirrors these. It adds routes only people can call: approve,
reject, release, answer, invite, export and delete.

### Approval requests (D31, step 1)

An agent asks the person to approve exact draft goals or proposed entries, and gets a link to
sky-brain's own page. The person decides there, signed in; no tool approves, and chat text or a
tool argument is never an approval (hard rule 3). Design: [vision/HATS-AND-APPROVAL.md](vision/HATS-AND-APPROVAL.md).

| MCP tool | REST | Who |
|---|---|---|
| `request_approval` | `POST /api/v1/approvals` (`items`: up to 20 of `{kind: goal or entry, id, save_to?, memory_type?}`, `reason`) | writers; run tokens refused |
| `approval_status` | `GET /api/v1/approvals/:id` | members of that brain |
| | `GET /api/v1/approvals` | pending requests in the person's brains |
| `list_approvals` | `GET /api/v1/approvals?since_hours=N` (1 to 168, D74) | every request of the last N hours in the person's brains, any status; run tokens refused |
| | `POST /api/v1/approvals/:id/approve` (optional `items: [{id, action, save_to?, memory_type?}]`, D39, D57), `/reject` | people only, owners and editors |

- Table `approval_requests` (migration 0010): the items with a **pin** each (a goal's status,
  last change and its tasks' last change; an entry's trust and version), status `pending`,
  `approved`, `rejected`, `expired` or `superseded`, who decided and when.
- **What the person saw is what is applied.** Approving checks every pin first; if anything
  changed, the request becomes `superseded` and nothing is applied. Then, in one transaction, each
  goal goes through `approveGoal` and each entry through `setTrustInTx`, so every rule of the
  person's own buttons (quarantine, role, About me owner only) holds. Rejecting applies nothing:
  the items stay drafts and proposals.
- **Item by item (D39).** Approve may name an action per item: `approve`, `reject` (entry
  rejected, goal cancelled) or `skip` (left as it was); only decided items are pin-checked. An
  approved entry with `save_to` another memory is approved and copied there as the person's own
  entry (ref `entry:<id>`); About me only for the owner. Each item's `outcome` and `saved_as` are
  kept on the request; it is `approved` if any item was approved, else `rejected`.
- **Memory types (D57).** An entry item may carry a suggested `memory_type`; the person's pick
  (default the suggestion) is applied on approve as their own new version, and to the copy when
  it is kept elsewhere. An approved entry may be asked about only with a `memory_type` (a
  re-type item, `retype: true`): a yes changes only its type, a no leaves it as it was.
- **Filing an approved entry (D70).** An approved entry may also be asked about with a `save_to`
  another memory than its own (a file item, `file: true`): a yes keeps the person's own copy
  there, exactly as Save to on a proposed entry; a no leaves it where it is, still approved. The
  Secretary routes approved Inbox items and the Librarian files approved lessons this way.
- **Reviewing proposed decisions.** An approval item for a proposed decision can name the
  approved decision it `revises` or explicitly `contradicts`. The request pins the related version.
  The reviewer sees the comparison or conflict if they can read that approved version. An
  ordinary entry reference stays a source. Approving requires that the related decision still
  be visible at the pinned version. The transaction locks the proposal and compared decisions
  before checking pins. Approval applies to the proposed entry.
- A request expires after 60 minutes (410 `expired`), is decided once (409 after), and one agent
  may have at most 10 open per person (429 `too_many_open`). Every step writes an audit row.
- Web: an **Approvals** tab lists what is waiting (refreshed every 20 seconds), and `/a/<id>` shows
  one request with a checkbox, a Reject and (entries) a "Save to" memory per item. Proposal details
  opens the pinned entry body and sources in the reviewer’s scope. A signed-out visit to `/a/<id>` returns there after
  sign-in. With two or more requests waiting, an **Approve all** bar (D72; sticky, at the bottom
  on a phone) sends every request at once as the person left its ticks. Current items start
  ticked unless they explicitly conflict with an approved decision. Matching proposals can
  be expanded to see their separate sources and choices. Unticked items are left as they are,
  a request with nothing picked stays waiting, and
  nothing is rejected that the person did not mark. It is the person's click; agents still
  cannot approve.
- **Home Screen app (D51).** `manifest.webmanifest`, the icons and iOS launch screens under
  `apps/web/public/app/` (drawn by `tools/gen-app-icons.mjs`) and the head tags in
  `apps/server/src/auth/pages/app-head.ts`, which the sign-in, consent and app pages all carry.
  It opens full screen; `apps/web/src/safe-area.css` keeps the pages clear of the notch and home
  bar. On iPhone: Safari, Share, Add to Home Screen. A Home Screen app keeps its own cookies, so
  the first open asks to sign in once; sign-in is a same-window redirect and stays in the app.
- **Web push alerts (D36).** On the Approvals tab, "Tell me when an agent asks" turns alerts on
  for that browser (permission asked only after the click; on iPhone after Add to Home Screen,
  with `manifest.webmanifest`). Routes, people only: `GET /api/v1/push/key`,
  `POST /api/v1/push/subscribe` (the browser's `PushSubscription`, `https` endpoint only) and
  `POST /api/v1/push/unsubscribe` (own rows only). Table `push_subscriptions` (migration 0012).
  When an **agent** creates a request, every subscription of its person gets a push with no item
  text ("An agent is waiting for your approval.") and the `/a/<id>` path; the send is awaited
  (4-second timeout) and never fails the request; 404 and 410 answers delete the subscription.
  The service worker (`apps/web/public/sw.js`) shows Approve and Review buttons; Approve posts
  with the session cookie like the page's button, and opens the page if that fails. Push is on
  only when `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` are set. Email comes later.

### The task board (D20)

| MCP tool | Does |
|---|---|
| `list_projects` | the projects of the person's workspaces; under an `identity?`, only its projects and shared ones (D80) |
| `create_project` / `rename_project` | a new project, or a new name for one (D45; the slug stays) |
| `list_goals` / `get_goal` | a project's goals with task counts; one goal with its tasks. An agent under an identity sees only that identity's projects and goals and shared ones; others are 404 (D80) |
| `propose_goal` | a draft goal (only a person approves it); `identity?` records the identity it belongs to (D75) |
| `add_tasks` | tasks with `depends_on` and `files`; a task added to an approved goal waits for approval |
| `next_task` | the next task the person may take now in a project, or null |
| `claim_task` / `renew_task` / `release_task` | a 10-minute lease and its `claim_seq`; `claim_task` also returns the `context` packet (§7); `identity?` must match the goal's, and the task records it (D75) |
| `report_task` | `done` with proof and up to 3 proposed `lessons`, or `failed` with a reason |

The MCP tools call the REST routers in process with the verified MCP actor, so both doors make
the same checks. REST routes:

| Route | Who |
|---|---|
| `GET /api/v1/me` | anyone signed in (the web page); a person also gets their `settings` (D78) |
| `PATCH /api/v1/me/settings` | people only, their own row: the interface language (D78) |
| `GET /api/v1/members?workspace_id=` | human owners; lists current brain members with name, email, role and granted identity names. Pending invitations appear in the invitations list. `identity_names: null` means access to the whole brain. |
| `GET /api/v1/invites?workspace_id=` | human owners; lists pending invitations |
| `POST /api/v1/invites`, `POST /api/v1/invites/:id/revoke`, `POST /api/v1/invites/:id/send-email` | human owners; email uses Resend when `RESEND_API_KEY` and `INVITE_FROM_EMAIL` are set; invitees sign in with the invited verified email and explicitly accept |
| `GET /api/v1/projects`, `POST /api/v1/projects`, `POST /api/v1/projects/:id/rename` | list: members; create and rename: owners and editors, and their agents (D45; a rename keeps the slug; audited as `project.create` / `project.rename` with the actor) |
| `POST /api/v1/projects/:id/identity` | people only (owners and editors): move a project to an identity or to none (D80; audited as `project.identity`). `POST /api/v1/projects` takes `identity_id?`; an agent may name only its own |
| `POST /api/v1/goals`, `GET /api/v1/goals?project_id=`, `GET /api/v1/goals/:id` | writers create drafts; members read |
| `POST /api/v1/goals/:id/tasks` | writers |
| `POST /api/v1/goals/:id/documents` | writers (people and agents); the entry must be one the caller may read, in the goal's workspace |
| `DELETE /api/v1/goals/:id/documents/:entryId` | people only |
| `POST /api/v1/goals/:id/approve`, `/cancel`, `/release`, `/archive`, `/unarchive`, `/send-to-long-term` (D60) | people only |
| `GET /api/v1/tasks/ready`, `GET /api/v1/tasks/:id` | members (a run token: its project) |
| `POST /api/v1/tasks/:id/claim`, `/renew`, `/release`, `/done`, `/fail` | writers; `renew` to `fail` need the holder's `claim_seq` |
| `POST /api/v1/tasks/:id/release-text` | people only |

A task is ready when its goal is approved by the caller's own person and not held, its text is
the text that was approved, every dependency is done, and it is pending (or its lease ran out).
A claim also waits while another live lease in the project holds an overlapping file on the same
branch: a claim may name the git `branch` its work goes to (D58), and two claims that both name
a branch and name different ones never block each other; a claim with no branch locks against
every branch. The holder shows its branch. A browser
session's writes must send `application/json` (415 `json_required` otherwise), so a cross-site
form cannot approve anything. The web page at `/` is built for fast review. "Today" is a digest
of up to ten goals waiting for the person (drafts, held goals, and approved goals whose tasks
were added or changed after approval, shown as "N new tasks to approve" from the goal's
`awaiting_approval`; longest-waiting first) with a
one-line summary of the last day; "All goals" is a card board with four columns (Needs you,
Waiting to start, Running, Done, in the order a goal moves); hovering a card shows its summary and opening one shows its
tasks in a dialog, as a numbered list or as a diagram of nodes (each dependency a line; layout
down, across or compact; pan, zoom and drag in the browser only, nothing saved). Picking a node
lights its direct dependencies and opens the same task card the list shows. Approve and reject (reject
cancels the goal) work on one goal or a selection; the page sends one request per goal, so bulk
review adds no new route and each goal keeps its own checks. Held goals are never approved in
bulk: the person reads and releases them one by one.

A goal can carry up to 20 documents: entries (markdown with the writer's summary) linked to it
in `goal_documents`. An agent writes one with `capture` and links it with the `attach_document`
MCP tool; `GET /goals` and `GET /goals/:id` return each goal's documents as summaries, never
bodies, and agents see only proposed or approved ones. On the board, hovering a card shows the
summaries; opening a document goes to its own page, `/docs/<entry id>` (D34). The page reads
the markdown with a small renderer that never inserts HTML, and edits it in four views (Read,
Sections, Source, Split) with a formatting bar, section moves, splits and merges, and undo; Save
writes a new version through `POST /entries/:id/versions`. A held document is shown as plain
text. People comment on a document (`entry_comments`): a note in a color on a selected passage
or on the whole text (`POST /entries/:id/comments`, writers; an agent comments too, marked as the
agent's, through the MCP `comment` tool, D45). Only people with a writer role resolve, reopen or
delete a comment (`POST /entries/:id/comments/:commentId/resolve`,
`DELETE /entries/:id/comments/:commentId`, people only). Secret-scanned, 2,000 characters, 200 per
entry. Whoever may read the entry reads its comments (`GET /entries/:id/comments`, and in
`GET /entries/:id`), so the model sees them with `get`. PDFs are not stored yet.

The brain view (D40) shows the layers. Clicking the sidebar's brand banner (the star brain and
the name), or the brain in the phone's top bar, opens it over the page: the brain forms, then splits into
Self-memory in the middle, the Board in front, the Inbox below and the Long-term memory behind, each in its
layer's colour with its name and count. A part chip's badge counts what waits for the
person, and coloured sparks mark agents working there now: they wrote there in the last ten minutes, or
hold a Board task (a live lease, read from the goals with running tasks). The view reads again
every 20 seconds. Picking a part
(click, legend chip, arrow keys, or a swipe) fills a side panel: what the layer is for, how many
items wait (with Review), the agents that wrote there, a search over that layer, and its newest
items; an item linked to another layer by an `entry:<id>` ref says so, and hovering it draws an
arc between the two parts. An item opens its document (`/docs/<id>`) or, for a goal, the Board with that goal open
(`/goals/<id>`, which picks the goal's project); "Open" goes to
the layer's own page, `/brain/about-me`, `/brain/notebooks` or `/brain/inbox`, which lists and
searches it. The banner's arrow drops the layers down under it in the sidebar (Self-memory, Long-term memory,
Inbox, Board, each in its colour, the current one marked; open by default, remembered per
browser, D41), so each layer is one click away. The view reads only existing routes (`GET /entries?layer=`, projects and goals,
approvals) and changes nothing.

**Focus mode** (D59) zooms into one part: the part panel's Focus button, or a double-click on the
brain. The picked part fills the middle with its stars gathered into clusters, one per memory type
(plus "Not sorted" when anything is), or on the Board one per newest goal with a star per task. Its
Keepers circle it on the inner orbit (Self-memory has none: only the person writes there), and each
hat is an arc on the outer orbit with that hat's Workers on it; a Worker holding a task sends
sparks into the part. The other three parts sit small in the corners and stay clickable, a row of
hat chips dims every hat but one (the hat lens), and Esc or "Whole brain" goes back. The panel has
three tabs: the part (counts per type, its Keepers, its Workers by hat), every agent, and the
picked agent (its job, what it is doing now, what waits for the person, and its instructions and
skills folded away). Focus reads `GET /agents`, `GET /agents/hats` and each profile's
`/activity` (the first 20), every 20 seconds while open, and changes nothing. The clusters turn
and their stars drift, so the part reads as alive; on a phone the hat chips (in each hat's colour)
name the hats instead of labels on the drawing. On a phone the panel under the drawing is a sheet
(D67): its handle, a scroll of its content or picking an agent slides it up over most of the
screen, and the handle brings the drawing back.

Turning rings belong to Focus mode only, and the fixed map of how the parts connect lives on the
About page (D62). The split brain view draws only the flows moving now (D66), each with its count:
Self-memory and Long-term memory → Board while an agent holds a task, Board → Inbox for agent notes
from the last hour, and Inbox → Long-term memory or Self-memory for items waiting for approval. The
panel lists them under "Moving now" until a part is picked.

**About your brain** (`/about`, in the sidebar after Book, D62) shows the brain whole, sized as on
the sign-in page, with the sign-in page's story. A click on the brain, or Show its parts (for a
phone), splits it; a part chip picks a part and brings its card into view; Whole brain puts it
back, and **Connections** (D61) draws the five flows between the parts as moving arrows:
Self-memory and Long-term memory feed the Board, a finished task sends lessons to the Inbox, and the
Inbox is kept into Long-term memory (or by the Consolidator at night) and into Self-memory. On a
phone the arrows carry numbers. Reduced motion keeps all of it still. A Cards / Table switch (remembered per browser) shows the parts as a card each or as one table
comparing them side by side; each gives its kind of memory, who writes it,
whether it fades, an example, and the part of a person's brain it copies; the page ends with how
the parts connect. It reads nothing and changes nothing.

On wide screens a button at the left of the top bar folds the side panel to a rail of icons
(the brain, the layers' coloured dots, the pages) and opens it again; each icon shows its name on
hover or focus, and the choice is remembered per browser (D48). Phones keep the menu button and
drawer.

## 9. Auth

Better Auth runs inside the server.

- **People** sign in with Perminister's OpenID Connect flow (D24). The app client's registration
  policy is "Public registration", so anyone with a Perminister account and a verified email may
  enter (`mayEnter`, D29); no organization or invitation is needed. Each person gets their own
  private workspace, as `owner`, with About me, an Inbox and a part of Long-term memory, at their first sign-in.
  A pending invitation is shown to its verified recipient. They may accept to join the shared brain,
  or continue to their own brain and decide later. Existing memberships remain valid.
  The browser brain selector scopes reads and writes for that view. MCP connections select their
  own brain during OAuth consent and retain that choice independently of browser navigation. An account without a verified email sees "No access".
  A session lasts 7 days from sign-in and is never extended by use, so access taken away in
  Perminister ends at the latest when the session runs out.
- **MCP clients** (claude.ai, Claude Code, Codex): Better Auth's `mcp()` plugin makes the server
  an OAuth 2.1 authorization server. claude.ai registers with a Client ID Metadata Document
  (`cimd()` plugin), uses PKCE, and returns to `https://claude.ai/api/mcp/auth_callback`. The
  login page is the same Perminister sign-in. Access tokens are JWTs whose audience is
  `https://<host>/mcp`, checked against the server's own keys. Dynamic client registration is
  on for MCP clients that cannot use CIMD (D49); registration only creates the client record,
  and tokens still need sign-in, access and consent. One ClientIdentityResolver names the agent for
  both kinds of client (D50): `mcp/<host>` from the CIMD URL or from a DCR client's single https
  redirect host, `mcp/localhost/<tag>` for a DCR client that only returns to loopback. The scopes
  `brain:read` and `brain:write` are advertised but not required on `/mcp` until write tools land.
- **Headless agents**: a person logs a machine in once, with the OAuth device flow:
  `POST /api/device/code`, the person approves the user code (`POST /api/v1/devices/approve`),
  and the machine polls `POST /api/device/token` for its device token (`sbd_`). Pathly then
  calls `POST /api/v1/run-tokens` with that device token and gets a run token (`sbr_`) that
  lasts at most 30 minutes and is bound to one workspace, one project, one role and a list of
  verbs: `read`, `plan` (create goals and tasks), `claim` (claim, renew, release) and `report`
  (done, fail). A device token may only mint. `GET /api/v1/devices` lists a person's devices and
  `POST /api/v1/devices/:id/revoke` ends one and every run token it minted.
- **Fallback**: if Better Auth's MCP support fails the T0 test, WorkOS AuthKit becomes the OAuth
  server and the rest of the design stays the same.
- **Dev header** (D15): sign-in is the real path; `/api/v1` knows the caller from the session
  cookie. The `X-Dev-Actor` header stays for `pnpm dev` only, when `NODE_ENV=development` and on
  127.0.0.1; otherwise the header is refused with 401, even next to a valid session.

## 10. Security bar

All of this is in place before real project data goes in:

- HTTPS only. Tokens only in the `Authorization` header. CORS limited to the app's own origin.
- Identity from the token or session only, never from the request body.
- Every query filtered by workspace membership, with tests proving one workspace cannot read
  another.
- The trust rules in section 6 enforced on the server, with tests.
- Secret scan, size caps and per-token rate limits on writes.
- Quarantine for web-sourced and instruction-like text.
- Fenced rendering in `context`.
- Append-only audit log.
- Export and hard delete for a whole workspace.
- No endpoint that can start, stop or steer anything outside sky-brain.

## 11. Tech stack

- **Language:** TypeScript everywhere, Node 22 LTS, pnpm workspaces.
- **Server:** Express 5, the MCP TypeScript SDK (streamable HTTP), Better Auth (`mcp`, `cimd`,
  `jwt`, device authorization, generic OAuth for Perminister sign-in), Drizzle ORM with drizzle-kit migrations, zod.
- **Database:** Postgres on Nanogres (D16). Full-text search with `tsvector` now. pgvector
  0.8.1 is enabled on the database (`halfvec`, HNSW indexes) and not used yet.
- **Web:** React and Vite, TanStack Query. Components from Pathly Studio are copied in where
  they fit, not imported.
- **Languages (D78):** the interface speaks English, Hebrew, Arabic, Russian and Spanish; Hebrew
  and Arabic run right to left. The words live in one catalog (`apps/web/src/i18n/`, the server
  pages' in `apps/server/src/auth/pages/words/`), the list of languages in
  `packages/shared/src/languages.ts`. What people and agents write, summaries, embeddings and
  everything agents read (tools, the book, error codes) stay as written. The pick is kept in the
  browser and on the account, and the sign-in and consent pages carry their own picker.
- **Colour palettes (D79):** Settings offers a preferred dark and light palette from
  panel-frame-ui's ten named palettes, or sky-brain's own Constellation Night and Dawn Star Chart
  (the default). The theme moves between the two; the pick is kept in the browser.
- **Tests:** Vitest. PGlite (Postgres running inside the test process) so tests need no Docker.
  One smoke test against a real Postgres in CI.
- **Layer 2 additions:** Yjs, BlockNote core packages (MPL-2.0; avoid `@blocknote/xl-*`, which
  are GPL-3.0 or commercial), Hocuspocus.

### Layout

```
apps/server      API, MCP, auth; serves the web build
apps/web         React app
packages/shared  entry types and zod schemas, used by the server, the web app and Pathly
docs/            plan, roadmap, decisions, tickets
vercel.json      Vercel project: build, function, rewrites (D16)
api/index.mjs    the Vercel function: the Express app
```

## 12. Deploy on Vercel

- `vercel.json` sets everything: install, build (web, server bundle, migrations), the
  function and the rewrites (D16). Setup is Add New → Project → import this repo, with the
  default settings.
- Environment variables, set in the Vercel project by hand:
  - `DATABASE_URL`: Nanogres app role (PgBouncer port 6432).
  - `MIGRATION_DATABASE_URL`: Nanogres migrate role (port 6433). Used only by the build.
  - `MIGRATION_DATABASE_ROLE`: the owner role from the migrate role's Nanogres snippet; the
    build runs `SET ROLE` to it before the migrations.
  - The auth settings from login-mcp: `PUBLIC_URL`, `BETTER_AUTH_SECRET`,
    `PERMINISTER_BASE_URL`, `PERMINISTER_APP_CLIENT_ID` and `PERMINISTER_APP_CLIENT_SECRET` (the
    names Perminister hands out; the older `PERMINISTER_CLIENT_ID` and `PERMINISTER_CLIENT_SECRET`
    are still read as a fallback). Values and steps are in [CONNECT.md](CONNECT.md).
- Production deploys from `main`. Other branches get preview URLs; previews never migrate.
- Health check at `/healthz`.
- Backups: test a restore before any real use.

## 13. Pathly integration

This work lives in `pathly-adapters`, not in this repo.

- **Settings:** `PATHLY_BRAIN_URL`, plus a device credential from a one-time `pathly brain login`.
- **Project id:** the normalized git remote.
- **Write:** the posting fragment copies decision, question and lesson rows to sky-brain. One
  way only at first.
- **Read:** `retrieve_board_context` adds the sky-brain `context` packet (rules and decisions in
  force) to every prompt.
- **Outbox:** if sky-brain cannot be reached, writes go to `pathly/outbox/<run_id>.jsonl` and are
  sent later. They are never dropped silently.
- **Tasks (D20):** a project linked to sky-brain (`.pathly/brain-link.json`) uses the
  cloud board as its only task store: Pathly pulls ready tasks with a run token, claims them, renews
  the lease while it works, and reports done with proof or failed. Unlinked projects keep
  Pathly's local board unchanged. The client that does this is a separate plan in
  pathly-adapters (plans/cloud-task-board/map.md § Follow-up: Pathly client).
- **Unchanged:** FSM state, events and telemetry stay in Pathly.
- **After the two-week test passes:** sky-brain becomes the only store for those entry kinds,
  and Pathly stops keeping them locally.

## 14. Risks

1. **Size.** This is a big product. Each layer must be in daily use before the next starts,
   and each layer must retire something in Pathly or feature-flow.
2. **Poisoned memory.** One bad entry reaches every agent that reads it. Trust rules, quarantine,
   fenced rendering and human-only rules are the answer; they are in Layer 1, not later.
3. **A brain nobody reads.** A connector being available does not make an agent call it. Reads
   are forced: Pathly fragments inject `context` into every run; a Claude Code SessionStart hook
   calls it; claude.ai project instructions say "check sky-brain first".
4. **Auth churn.** Better Auth's MCP support is new and parts of its docs are in beta. Ticket T0
   proves it end to end before anything is built on it. WorkOS AuthKit is the fallback.
5. **The name.** Skypoint sells "skyBrain", an AI memory product for healthcare. That is fine for
   our own and open-source use. Pick a distinct product name before any commercial launch.
