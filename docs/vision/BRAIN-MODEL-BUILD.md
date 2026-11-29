# Building the brain model: the implementation plan

**Status:** plan, 29 Nov 2026, for [BRAIN-MODEL.md](BRAIN-MODEL.md) (D53, D54, D55) and the
focus-mode mock in [brain-model/brain-focus.html](brain-model/brain-focus.html). Tracked on the
sky-brain board as the goal "Build the brain model (D53-D55)". Decisions made while building are
D56, D57 and D59 in [DECISIONS.md](../DECISIONS.md).

Not in scope: the deep research on agent self-improvement (still an open question to shammai),
board triggers and activations (D25 part 4) and per-agent scopes (D25 part 2). The Coach and the
Consolidator are built as recipes an agent follows in the person's own model, like the Secretary.

## Rules that hold throughout

- Agents only propose; approve, reject, delete, rules, Self-memory and sharing stay human-only
  (hard rule 3, D45). Every new write path has an allowed and a refused test.
- The server calls no LLM except embeddings. Keepers run in the person's connected model.
- Generic tables: new columns on `entries`, `entry_versions` and `agent_profiles`, no table per
  type or per agent. Every new query is filtered by membership or by the owning person, with a
  cross-workspace (or cross-person) test.
- Stored names do not change: layers stay `core`, `long`, `short`, `working`; Keepers stay
  `steward`. Only what people see changes.

## PR A: the memory type (D56)

**Data.** Migration `0017_memory-type`: enum `memory_type` (`episodic`, `semantic`,
`procedural`) and two nullable columns on `entries` and `entry_versions` through `entryText()`, so
both are versioned like the rest of the text:

- `memory_type`: which memory system the entry belongs to. Null is "not sorted yet". No backfill.
- `for_agent`: the profile slug a procedural entry is a skill of (D54: a skill belongs to one
  profile). Null for everything else.

**Writes.**

- `capture` and `report_task` lessons take optional `memory_type` and `for_agent`. The writing
  agent sets the type on its own proposed entry (D54). `for_agent` needs `memory_type:
  procedural`.
- A person's new version (`POST /entries/:id/versions`, the web type chip) may set or clear both.
- Agents never change an approved entry's type directly: they propose it through an approval item
  (PR B).

**Reads.**

- `search` and `context` take `type` (one memory type) as a filter.
- The wire `Entry`, `EntryVersion` and `PacketItem` carry `memory_type` and `for_agent`.
- The `claim_task` and `context` packet gains a first section, **How you work here**: the
  caller's approved procedural entries, first those tagged for its own profile, then untagged ones
  under its hat; never another profile's skills. Fenced like every other section.

**Web.**

- A type chip on each entry (Inbox, Long-term memory, Self-memory, the entry page) and a picker to
  change it. Labels in Hebrew (אפיזודי, סמנטי, פרוצדורלי) when the browser's language is Hebrew
  (`apps/web/src/memoryType.ts`).
- Renames (D55): every visible "About me" reads **Self-memory** and every "Notebooks" reads
  **Long-term memory**, in the web app, the book chapters and the MCP tool descriptions. Stored
  names and tool arguments stay.

**Tests.** Capture with a type (agent, allowed); `for_agent` without procedural (refused);
revise type by a person (allowed) and by an agent (refused, as today); search `type` filter;
cross-workspace search with `type`; the packet's skills section shows the profile's own skills,
not another profile's, and nothing from another workspace.

## PR B: Keepers, Workers and the hat and agent menu (D57)

**Data.** Migration `0018_profile-hat`: nullable `hat_id` and `template` on `agent_profiles`.
A Worker may be bound to one hat (its Workers appear under that hat); a Keeper never has a hat
(check constraint). `template` names the built-in template it came from.

**Templates** (`packages/shared/src/agent-templates.ts`), each with a slug, name, kind, brain part,
one-line job and numbered instructions (the mock's Instructions list):

| Template | Kind | Part | Job |
| --- | --- | --- | --- |
| Secretary | Keeper | Inbox | Types and routes new items, one approval with Save to per item |
| Librarian | Keeper | Long-term memory | Sorts only: type, summary, links, duplicates, stale entries |
| Coach | Keeper | Board | Debriefs finished goals (up to 5 lessons per Worker) and proposes instruction changes (old line, new line, evidence), keep or roll back after 5 tasks |
| Consolidator | Keeper | Inbox to Long-term | Nightly, at most 30 entries; a fact needs 3 independent episodes; a lesson seen twice becomes procedural; contradictions become "still true?" cards; one Digest of at most 10 |
| Builder | Worker | Board | Does tasks under its hat |
| Reviewer | Worker | Board | Checks the work under its hat |
| Product owner | Worker | Board | Plans goals under its hat |

An agent's **instructions** are its template's lines plus its **skills**: the approved procedural
entries tagged for it. The Coach changes instructions only by proposing such an entry (old line,
new line, evidence); approving it is the change, and entry versions keep every earlier one.
Rolling back is the Coach proposing the reverse, or the person rejecting the entry.

**Server.**

- `POST /agents/profiles` takes optional `template` and `hat_id`; `PATCH /agents/profiles/:id`
  sets a Worker's hat (people only; a hat of a brain the person owns).
- `GET /agents/profiles/:id/activity`: what the agent is doing now (tasks in progress it holds)
  and what waits for the person (its proposed entries), from the person's own brains only.
- `whoami` gains `menu`: each hat with its Workers, plus the Keepers (no hat), and the suggested
  pick (the bound profile, else none). A bound app gets only its own row.
- New read-only MCP tool `role { slug }`: that profile's instructions, its hat and its skills,
  fenced. It is how "be the Librarian" works: the model loads the role's instructions and skills.
  It never changes who signs the writes (hard rule 2): writes stay signed by the bound profile.
- `request_approval` items take an optional `memory_type`: the Secretary's or Librarian's
  suggested type. On approve the person's choice is applied as their own new version (or on the
  copy when kept elsewhere). The approval page shows it and lets the person change it.

**Book recipes** (`docs/vision/book/08-recipes.md`, regenerated with `pnpm book:gen`):
`pick-role` (the menu), `triage-inbox` (Secretary), `sort-long-term` (Librarian),
`goal-debrief` (Coach, run by the agent that reports a goal's last task), `coach-instructions`
(Coach, weekly), `consolidate` (Consolidator, nightly).

**Web.** The Agents page: quick add for all seven templates, a hat picker per Worker, the
template's instructions, and the agent's skills.

**Tests.** Template create and hat binding (allowed; refused for another person's hat and for a
Keeper with a hat); activity is per person; whoami menu with and without a bound app; `role`
returns only the person's own profile and skills; approval with a `memory_type` applies the type
as the person's version; an agent cannot set a type on an approved entry any other way.

## PR C: the brain view's Focus mode (D59)

Built into the existing brain view (`apps/web/src/brain/`), in the same constellation style, from
the mock:

1. **Enter** with the part panel's Focus button or a double-click. The part moves to the middle;
   the other three shrink to the corners and stay clickable.
2. **Types inside the part:** stars gather into three clusters (episodic, semantic, procedural,
   plus "not sorted"), each with its hue, label (Hebrew in Hebrew) and count. On the Board the
   clusters are goals.
3. **Keepers on the inner orbit:** the part's Keeper as a bright named star (Secretary around the
   Inbox, Librarian around Long-term memory, Coach around the Board). Self-memory shows "only you
   write here".
4. **Hats on the outer orbit:** each hat as a coloured arc with its Workers as small stars with
   initials; a Worker with a task in progress sends a spark. A hat with no Workers is a faint arc.
5. **Hat lens chips:** picking a hat lights its arc and keeps only the stars it can reach bright.
6. **Tabbed panel:** the part (counts per type, Keepers, Workers by hat), Agents, and the agent
   picked, with Doing now and collapsible Instructions (template lines plus skills).
7. **Leave** with Esc or Back. Reduced motion keeps the orbits still; on a phone the orbit detail
   moves to the sheet.

Data comes from the endpoints above: entries per layer with their `memory_type` and capture hat,
profiles with hats and templates, and each agent's activity.

**Tests.** Unit tests for the layout helpers (clusters per type, arcs per hat) and a Playwright
screenshot check of the focused view on desktop and phone.

## Order and merging

PR A, then PR B, then PR C, each merged to main once `pnpm health`, `pnpm test` and `pnpm build`
pass (shammai approved merging to main, 29 Nov 2026). After each merge: update `docs/PLAN.md`
where behaviour changed, close the board task with proof, and capture lessons.
