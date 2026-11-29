# Brain model: hats, brain parts and agents

**Status:** proposal, D53 in [`docs/DECISIONS.md`](../DECISIONS.md), 29 Nov 2026. Not built.
Readable version with a diagram: https://claude.ai/artifact/GDMzFp2CQTTANjb1bQc4xv

It answers three questions shammai raised on 29 Nov 2026:

1. Long-term memory in psychology is split into episodic, semantic and procedural memory
   (זיכרון אפיזודי, סמנטי ופרוצדורלי). Can sky-brain's long-term memory use that split?
2. Does the research divide the brain differently from how we divided it, and should we manage
   the brain differently?
3. Should every agent be connected to a specific part of the brain, with built-in agents (a
   librarian for long-term memory, a secretary for the Inbox) that keep the brain in order, and
   the hat deciding which agents come up?

It builds on [BUILD-PLAN.md](BUILD-PLAN.md), [AGENTS.md](AGENTS.md) (D25, D26),
[HATS-AND-APPROVAL.md](HATS-AND-APPROVAL.md) (D30, D31, D42, D44) and
[HUMAN-MEMORY.md](HUMAN-MEMORY.md).

## Summary

The brain becomes a grid of **layer × memory type**, run by **processes**, and each process is
owned by an **agent**. A **hat** is the lens that picks which parts of the grid, and which agents,
are in focus. Three changes make this real:

1. **Three long-term memory types.** Every entry gets an optional `memory_type`: episodic (what
   happened), semantic (what is true) or procedural (how to do it). It is a field on entries, not
   three new tables.
2. **Processes, not just boxes.** Encoding, consolidation, retrieval and forgetting each get an
   owner. Retrieval stays plain server code; the other three are agents that propose.
3. **Two kinds of agents.** *Keepers* look after the brain itself and work under every hat: the
   Secretary (Inbox) and the Librarian (Notebooks), later the Consolidator. *Workers* belong to a
   hat: under the developer hat, the Builder and the Reviewer show up.

The rules stay as they are: agents propose and the person approves, sky-brain calls no LLM except
for embeddings, and the tables stay generic. **The first slice** is the `memory_type` field plus
the Secretary triaging the Inbox, which reuses the item-by-item approval with "Save to" (D39).

## 1. Three long-term memory types

The research splits long-term memory this way. Tulving (1972) separated **episodic** from
**semantic** memory, and Squire (1987, 2004) placed both under *declarative* memory, beside
*procedural* memory, which is non-declarative (Cohen and Squire 1980: knowing how vs knowing
that). sky-brain follows that split.

| Type | Hebrew | Holds | In sky-brain | Example |
| --- | --- | --- | --- | --- |
| Episodic | זיכרון אפיזודי | What happened, when, where, with whom | Session notes, board runs, conversations, observations | "On 26 Nov the hats PR broke the approval link" |
| Semantic | זיכרון סמנטי | Facts and meaning, free of when they were learned | Decisions, facts, knowledge, most of About me | "sky-brain uses Postgres as the source of truth" |
| Procedural | זיכרון פרוצדורלי | How to do things | Recipes, rules of work, lessons, skills | "Before a PR, run `pnpm health`" |

**A field, not three stores.** The type goes on each entry version as `memory_type` (episodic,
semantic, procedural, or empty for "not sorted yet"). It is separate from the two fields we
already have:

- `kind` (D22) says **how sure** we are: fact, decision, hypothesis, observation, external.
- `topic` says **what role** it plays: rule, question, answer, lesson, note, artifact.
- `memory_type` says **which memory system** it belongs to, so it decides how the entry is
  encoded, consolidated, found and forgotten.

Good defaults follow from the other two fields: an `observation` is usually episodic, a `fact` or
`decision` semantic, a `rule` or `lesson` procedural. The writer suggests the type and the
Librarian corrects it.

**Each type is handled differently.**

- *Episodic* entries must keep their context: time, hat, project, the agent that wrote them. The
  capture context we already store (HUMAN-MEMORY principle 4) is exactly that. They stay verbatim
  and are never rewritten.
- *Semantic* entries are gists. They carry `derived_from` links to the episodes they came from, so
  "why do we believe this?" can always be replayed.
- *Procedural* entries are short and imperative. Once approved, they are what an agent's skills
  are made of (AGENTS.md part 3), so "how I work" lives in the brain instead of in each client's
  config file.

**Consolidation turns episodes into facts and habits.** Recent episodes are held in one system and
slowly turned into general knowledge in another (McClelland, McNaughton and O'Reilly 1995,
complementary learning systems). Over time a memory loses its details and keeps its gist, while
the detailed episode can still coexist (Winocur and Moscovitch 2011). Repeated practice turns
know-that into know-how (Anderson 1982, knowledge compilation). In sky-brain:

- Five episodes about the same choice become one proposed **semantic** entry ("we use X"), linked
  back to them.
- The same lesson learned three times becomes one proposed **procedural** entry ("always do Y").
- The episodes are kept, not deleted. Only their retrieval strength fades (Bjork and Bjork 1992).

## 2. The brain as a grid, run by processes

The research divides memory along **two axes and a set of processes**, while sky-brain so far
divided it along one axis only. Our layers follow *time and stage*, as in Atkinson and Shiffrin
(1968): a capture arrives, is worked on, and is kept. Tulving and Squire add the *type* axis from
part 1. And most modern work puts the weight on what memory *does*: encoding, consolidation,
retrieval and forgetting (Craik and Lockhart 1972; Tulving and Thomson 1973; Bjork and Bjork 1992).

Three places where our layers differ from the textbook:

- **The Inbox is not short-term memory.** In psychology, short-term memory lasts seconds. Our Inbox
  is closer to the hippocampus in the complementary-learning-systems model: a store of recent
  episodes waiting to be consolidated. Keep the name, change how we explain it.
- **The Board is working memory.** It matches Baddeley's working memory (2000): a limited workspace
  that holds what the current goal needs, with an "episodic buffer" that pulls in long-term
  memories. The context packet (about 4 chunks, Cowan 2001) already is that buffer.
- **About me is part of long-term memory, not a fifth kind.** Conway's self-memory system (Conway
  and Pleydell-Pearce 2000) treats the self as long-term knowledge that is always active and
  steers what gets encoded and recalled. That is why About me is always loaded and only the person
  writes it. It is mostly semantic (who I am) with a few key episodes (defining moments).

So we keep the four layers, because they are also the lines of permission and approval, and add
the type axis across them:

| Layer ↓ / type → | Episodic | Semantic | Procedural |
| --- | --- | --- | --- |
| **About me** (always loaded) | A few defining moments | Who I am: role, values, family, stack | How I like to work: short answers, Hebrew first |
| **Notebooks** (long-term) | Kept episodes: incidents, meetings worth remembering | Facts and decisions | Recipes, rules, lessons, skills |
| **Inbox** (recent) | Almost everything starts here | A fact captured in passing | A tip captured in passing |
| **Board** (working) | Task events and reports | The goal's attached spec | The skills the packet hands a task |

**Each process has one owner.**

| Process | What it does | Owner | Runs as |
| --- | --- | --- | --- |
| Encoding | Gives a new entry its summary, type, tags, links and the questions it answers | The writing agent, then the **Secretary** (Inbox) and **Librarian** (Notebooks) | Agents that propose |
| Consolidation | Turns episodes into facts and habits, merges duplicates, fills the Digest | **Consolidator** (later; the Librarian starts this job) | A scheduled run in the person's model |
| Retrieval | Builds search results and the context packet: hat lens, hybrid search, About me, rules | **Server code** | No agent, so it stays fast, cheap and testable |
| Forgetting | Lets unused Inbox items fade, archives stale Notebook entries, never deletes | **Secretary** (Inbox), **Librarian** (Notebooks) | Proposals; decay is a ranking signal |

Retrieval is deliberately not an agent. It runs on every call, so it has to be quick and the same
every time, and it already exists (D44, D47). The other three are judgment calls, which is what
agents are for.

## 3. Agents: Keepers and Workers

shammai's idea, "each part of the brain has a role agent, and the hat decides which ones come up",
ties hats, brain parts and agents into one model. It splits agents into two kinds.

```mermaid
flowchart LR
  subgraph keepers["Keepers: built in, under every hat"]
    lib["Librarian<br/>encodes, types and links"]
    sec["Secretary<br/>types and routes items"]
    con["Consolidator (later)<br/>episodes into facts"]
  end
  subgraph parts["Brain parts"]
    about["About me<br/>always loaded, person writes it"]
    nb["Notebooks<br/>long-term memory"]
    inbox["Inbox<br/>recent episodes"]
    board["Board<br/>working memory"]
  end
  subgraph dev["Developer hat: Workers that appear"]
    builder["Builder<br/>does dev tasks"]
    rev["Reviewer<br/>checks the work"]
  end
  lib --> nb
  sec --> inbox
  con -.-> nb
  dev -- in focus --> nb
  dev -- works on --> board
```

**Keepers look after the brain itself.** They are built in, the person turns each one on, and
they work under every hat, because the Inbox and the Notebooks need care whatever the person is
doing. They are the Stewards from [VISION.md](VISION.md) under friendlier names.

| Keeper | Brain part | Its job | Was (VISION.md) | When |
| --- | --- | --- | --- | --- |
| **Secretary** | Inbox | Reads each new item, gives it a type, and routes it: to a Notebook, to a project's Board as a task, to About me as a suggestion, or lets it fade | Part of the Curator | First slice |
| **Librarian** | Notebooks | Encodes well: summary, type, tags, links, "questions this answers"; spots duplicates and stale entries; proposes archiving | Curator + Archivist | Second |
| **Consolidator** | Inbox → Notebooks | The nightly "sleep": replays new episodes next to old entries and proposes facts and habits; fills the Digest | Consolidator (+ Auditor) | Later, build step 6 |

**Workers do the person's work, and they belong to a hat.** A hat is the lens: it picks the brain
parts in focus (its Notebooks, Inbox, Board and About me entries, D30/D44) **and** which Workers
appear.

| Hat | Brain parts in focus | Workers that appear |
| --- | --- | --- |
| Developer ("I am a computer developer") | Dev projects' Boards, the Work notebook, procedural memory on how the person codes | **Builder** (today's Doer), **Reviewer**, later the PO |
| Parent | Family notebook, the School year board, About me as parent | None at first; a Planner when a need shows up |
| Personal | Personal notebooks | None at first |

This matches how human memory works: the context you are in decides which memories and which
skills come to mind (encoding specificity, Tulving and Thomson 1973; the working self, Markus and
Wurf 1987).

**Every agent is scoped to brain parts.** Whether it is connected through Claude, Codex or Muse, or
made by hand on the Agents page, an agent is a profile (D26) with:

- **a hat** (from its binding, never chosen by the agent itself; Keepers have none, Workers have
  one),
- **a scope**: which layers, memory types and memories or projects it may read and propose into
  (D25 part 2, with one new target kind, `type:<episodic|semantic|procedural>`),
- **skills**: approved procedural entries tagged for it (D25 part 3).

The effective right of a call stays the lowest of the person's role, the token's role, the
profile's scope and the hat's reach. A Keeper or a Worker can only narrow; none of them can
approve.

**Start with three agents.** Secretary, Librarian and Builder cover the Inbox, the Notebooks and
the dev Board. Add the next one only when a real, repeated need shows up, preferably when the
Consolidator's Digest suggests it (as with hats, D30).

## 4. How it fits what we already decided

Nothing here overturns an earlier decision. It names and orders work that was already planned.

| Decision | What it said | What this design adds |
| --- | --- | --- |
| D22 kind and trust | `kind` and trust are separate; only a person raises trust or changes kind | `memory_type` is a third field. Proposed rule: an agent may set it on its own proposed entries; on approved ones it only proposes |
| D25 profiles (open) | Scopes, skills and triggers per agent | Scope targets gain `type:`; skills come from procedural entries; Keepers are the first users of triggers |
| D26 identity | One profile per connected app | Keepers and Workers are profile templates (`kind` keeper or worker, was steward or worker) |
| D30, D42, D44 hats | A hat is a lens that only narrows | A hat also picks which Workers appear. Keepers run with no hat |
| D31, D39 approval | Only a person approves; item by item, with "Save to" | The Secretary's routing is one approval request with a "Save to" per item |
| D45 everyday actions | Agents do everyday work; approve, delete and About me stay human | Keepers only propose; letting an item fade is not a delete |
| BUILD-PLAN rule 5 | sky-brain calls no LLM except embeddings | Keepers run in the person's connected model, on request or on a schedule, never on the server |
| BUILD-PLAN step 6 | One Steward, the Consolidator | Comes after the Secretary and the Librarian, which prepare its input |

## 5. The first thin slice

Two pieces, one small PR each, and almost no new machinery.

**Slice A: the `memory_type` field.**

- Migration: a `memory_type` enum (episodic, semantic, procedural) on entry versions, nullable, so
  it is versioned like the rest of an entry's text (`entryText()` in
  `packages/db/src/memory-schema.ts`). Empty means "not sorted yet". No backfill; the Secretary
  and the Librarian propose types for old entries.
- `capture` and `report_task` lessons take an optional `memory_type`; `search` and `context` take a
  `type` filter.
- The `claim_task` packet puts the active hat's approved procedural entries first, so a Builder
  starts with "how you work here".
- The web shows the type as a chip on each entry, and the person can change it.
- Tests: allowed and refused writes, a cross-workspace read, and the filter under a hat.

**Slice B: the Secretary triages the Inbox.**

1. The person says "triage my inbox" in any connected app, or a daily scheduled routine in their
   model does it.
2. The agent wears the Secretary profile and reads the Inbox's newest items
   (`search { layer: "short" }`).
3. For each item it calls `context` to see the person's hats, Notebooks, projects and rules, then
   picks a type and a route: a Notebook, a project's Board as a task, an About me suggestion, or
   "let it fade".
4. It sends one approval request, one item per entry, with "Save to" preselected (D39). Board
   routes become a proposed goal or task.
5. The person approves, changes or skips item by item. Skipped items stay in the Inbox and fade as
   usual.

What Slice B needs: a built-in Secretary profile template, a book recipe `triage-inbox`, and
`request_approval` items that can carry a suggested `memory_type`. It needs no triggers, no new
tables and no server-side model.

**How we know it works:** for two weeks, count how many of the Secretary's routes the person
accepts unchanged, changes, or rejects. If most are accepted, build the Librarian next; if not,
fix the recipe first.

**Not in the slice:** the Librarian, the Consolidator, per-hat Workers, scopes (D25 part 2) and
triggers (D25 part 4).

## 6. Open questions

- May an agent set `memory_type` on its own proposed entries (recommended), or only propose it like
  `kind`?
- Should Keepers see across all hats (recommended: yes, with no hat, proposing only), or should
  each hat get its own Secretary?
- Do Inbox items get a type when captured, or only when the Secretary routes them (recommended:
  suggested at capture, settled at routing)?
- Rename "Stewards" to "Keepers" and "Doer" to "Builder" across the docs and the Agents page?
- When an approved procedural entry is tagged for a profile, does it become that profile's skill
  directly (recommended), or does a skill stay a separate record (D25 part 3)?
- Show the three types in Hebrew in the app (אפיזודי, סמנטי, פרוצדורלי) when the person's language
  is Hebrew?

## Sources

Classic works, cited from the research already in the repo ([HUMAN-MEMORY.md](HUMAN-MEMORY.md)
and its [report](https://claude.ai/artifact/XeikKAahzyCFfoRv8wdoRZ)).

- Tulving, E. (1972). Episodic and semantic memory.
- Squire, L. R. (1987). *Memory and Brain*; Squire (2004), Memory systems of the brain: a brief
  history and current perspective.
- Cohen, N. J. and Squire, L. R. (1980). Preserved learning of pattern-analyzing skill in amnesia:
  dissociation of knowing how and knowing that.
- Atkinson, R. C. and Shiffrin, R. M. (1968). Human memory: a proposed system and its control
  processes.
- Craik, F. I. M. and Lockhart, R. S. (1972). Levels of processing.
- Tulving, E. and Thomson, D. M. (1973). Encoding specificity and retrieval processes in episodic
  memory.
- Anderson, J. R. (1982). Acquisition of cognitive skill.
- Bjork, R. A. and Bjork, E. L. (1992). A new theory of disuse and an old theory of stimulus
  fluctuation.
- McClelland, J. L., McNaughton, B. L. and O'Reilly, R. C. (1995). Why there are complementary
  learning systems in the hippocampus and neocortex.
- Baddeley, A. (2000). The episodic buffer: a new component of working memory?
- Conway, M. A. and Pleydell-Pearce, C. W. (2000). The construction of autobiographical memories in
  the self-memory system.
- Cowan, N. (2001). The magical number 4 in short-term memory.
- Winocur, G. and Moscovitch, M. (2011). Memory transformation and systems consolidation.
- Markus, H. and Wurf, E. (1987). The dynamic self-concept.
