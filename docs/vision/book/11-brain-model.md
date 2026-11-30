# 11. The brain model: memory types, Keepers, Workers and roles

## The brain as a grid

The brain has four **layers** (Self-memory, Long-term memory, Inbox, Board), and every entry may
also have a **memory type**, the split psychology uses for long-term memory:

| `memory_type` | Holds | Example |
| --- | --- | --- |
| `episodic` | What happened, when, with whom | "On 26 Nov the hats PR broke the approval link" |
| `semantic` | What is true: facts and decisions | "sky-brain uses Postgres as the source of truth" |
| `procedural` | How to do things: recipes, rules of work, lessons, skills | "Before a PR, run `pnpm health`" |
| (empty) | Not sorted yet | |

`kind` still says how sure an entry is, and `topic` what role it plays; `memory_type` says which
memory system it belongs to. Good defaults: an observation is usually episodic, a fact or decision
semantic, a lesson procedural (lessons from `report_task` are procedural unless you say otherwise).

- **You set the type** on what you capture (`capture { memory_type }`). After that only the person
  changes it; to suggest a new type for an entry, put `memory_type` on its `request_approval` item.
- **Find by type:** `search { type }` and `context { type }`.
- **Skills:** a procedural entry with `for_agent: "<role slug>"` is that role's skill once approved.
  It reaches only that role: a Builder's skill never reaches the Librarian.

## Keepers and Workers

Every agent is a **role** the person made on the Agents page, usually from a template.

**Keepers** look after the brain itself. They have no identity, see every identity, and only propose:

| Keeper | Part | Job | Recipe |
| --- | --- | --- | --- |
| Secretary | Inbox | Types and routes new items: one approval with Save to per item | `triage-inbox` |
| Librarian | Long-term memory | Sorts only: type, summary, links, duplicates, stale entries | `sort-long-term` |
| Coach | Board | Debriefs finished goals; proposes better instructions for every agent | `goal-debrief`, `coach-instructions` |
| Consolidator | Inbox to Long-term memory | Nightly: episodes into facts and habits, one Digest | `consolidate` |

**Workers** do the person's work and belong to an **identity**: under the Developer identity, the
Builder, the Reviewer and the Product owner. An identity picks both the part of the brain in focus
and the Workers that appear.

## Your role in this session

1. `whoami` returns `menu`: each identity with its Workers, then the Keepers. If `menu.suggested` is
   set, the person bound this app to that role: use it and skip the menu.
2. Otherwise offer the person the menu, mark the role that fits their request, and let them pick.
3. `role { slug }` loads the pick: its job, identity, numbered instructions and skills. Follow them.
4. The person may ask you to switch at any time ("be the Librarian"): call `role` again.
5. **Sign your writes with the role** (D69): every write tool takes `role`. Pass the role you
   loaded, and the write is signed `<app>/<role>` (for example `mcp/claude.ai/librarian`), so the
   person sees which role did it. `whoami`'s `agent.roles` lists the roles this app may use; empty
   means any of the person's roles. The person may allow an app several roles on the Agents page,
   so one session can work as the Secretary and then as the Librarian.

A role changes **how you work and how your writes are signed, never what you may do**: no role
adds a right. Agents still never approve, reject or delete.

## How agents get better

Instructions are the template's lines plus the role's skills. The Coach proposes a change as one
procedural entry tagged for that role (*old line, new line, evidence*); the person's approval is
the change, and every earlier version is kept. It learns from rejections with reasons, redone
tasks and comments, proposes at most 2 lessons per Worker after a goal and one change per role at a
time, and checks a change after 5, 10 and 20 tasks; it proposes the rollback when redoing clearly
rose, or at once when the person says the change made things worse (D63).

## Its APIs (generated)

- **whoami** · read-only → `menu { identities[{ identity, workers }], keepers, no_identity, suggested }`.
- **role** · read-only · `slug` → `role { slug, kind, identity, job, recipe, instructions[], skills[] }`
  and a text card with the skills fenced as quoted data.
- **capture** · writes · `memory_type?`, `for_agent?` (procedural only).
- **search**, **context** · read-only · `type?`.
- **request_approval** · items take `memory_type?`; on an approved entry it asks to re-type it,
  and `save_to` another part asks to keep it there too (D70).

## Recipe: start as a role

1. `whoami`, read `menu`
2. Offer the menu (or use `suggested`), then `role { slug }`
3. Follow the role's recipe from `book { id: "recipes" }`
