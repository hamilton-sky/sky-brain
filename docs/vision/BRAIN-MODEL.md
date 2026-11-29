# Brain model: identities, brain parts and agents

**Status:** proposal, D53 in [`docs/DECISIONS.md`](../DECISIONS.md), 29 Nov 2026; shammai's answers to
its open questions are D54. Being built: the plan is [BRAIN-MODEL-BUILD.md](BRAIN-MODEL-BUILD.md);
the memory type and the Self-memory / Long-term memory names are built (D56); Keepers, identity
Workers, the menu, `role` and typed approvals are built (D57); the brain view's Focus mode is
built (D59).
Readable version with a diagram: https://claude.ai/artifact/GDMzFp2CQTTANjb1bQc4xv

It answers three questions shammai raised on 29 Nov 2026:

1. Long-term memory in psychology is split into episodic, semantic and procedural memory
   (זיכרון אפיזודי, סמנטי ופרוצדורלי). Can sky-brain's long-term memory use that split?
2. Does the research divide the brain differently from how we divided it, and should we manage
   the brain differently?
3. Should every agent be connected to a specific part of the brain, with built-in agents (a
   librarian for long-term memory, a secretary for the Inbox) that keep the brain in order, and
   the identity deciding which agents come up?

It builds on [BUILD-PLAN.md](BUILD-PLAN.md), [AGENTS.md](AGENTS.md) (D25, D26),
[HATS-AND-APPROVAL.md](HATS-AND-APPROVAL.md) (D30, D31, D42, D44) and
[HUMAN-MEMORY.md](HUMAN-MEMORY.md).

## Summary

The brain becomes a grid of **layer × memory type**, run by **processes**, and each process is
owned by an **agent**. An **identity** is the lens that picks which parts of the grid, and which agents,
are in focus. Three changes make this real:

1. **Three long-term memory types.** Every entry gets an optional `memory_type`: episodic (what
   happened), semantic (what is true) or procedural (how to do it). It is a field on entries, not
   three new tables.
2. **Processes, not just boxes.** Encoding, consolidation, retrieval and forgetting each get an
   owner. Retrieval stays plain server code; the other three are agents that propose.
3. **Two kinds of agents.** *Keepers* look after the brain itself and work under every identity: the
   Secretary (Inbox) and the Librarian (Notebooks), later the Consolidator. *Workers* belong to a
   identity: under the developer identity, the Builder and the Reviewer show up.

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

- *Episodic* entries must keep their context: time, identity, project, the agent that wrote them. The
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
| Retrieval | Builds search results and the context packet: identity lens, hybrid search, About me, rules | **Server code** | No agent, so it stays fast, cheap and testable |
| Forgetting | Lets unused Inbox items fade, archives stale Notebook entries, never deletes | **Secretary** (Inbox), **Librarian** (Notebooks) | Proposals; decay is a ranking signal |

Retrieval is deliberately not an agent. It runs on every call, so it has to be quick and the same
every time, and it already exists (D44, D47). The other three are judgment calls, which is what
agents are for.

## 3. Agents: Keepers and Workers

shammai's idea, "each part of the brain has a role agent, and the identity decides which ones come up",
ties identities, brain parts and agents into one model. It splits agents into two kinds.

```mermaid
flowchart LR
  subgraph keepers["Keepers: built in, under every identity"]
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
  subgraph dev["Developer identity: Workers that appear"]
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
they work under every identity, because the Inbox and the Notebooks need care whatever the person is
doing. They are the Stewards from [VISION.md](VISION.md) under friendlier names.

| Keeper | Brain part | Its job | Was (VISION.md) | When |
| --- | --- | --- | --- | --- |
| **Secretary** | Inbox | Reads each new item, gives it a type, and routes it: to a Notebook, to a project's Board as a task, to About me as a suggestion, or lets it fade | Part of the Curator | First slice |
| **Librarian** | Notebooks | Encodes well: summary, type, tags, links, "questions this answers"; spots duplicates and stale entries; proposes archiving | Curator + Archivist | Second |
| **Consolidator** | Inbox → Notebooks | The nightly "sleep": replays new episodes next to old entries and proposes facts and habits; fills the Digest | Consolidator (+ Auditor) | Later, build step 6 |

**Workers do the person's work, and they belong to an identity.** An identity is the lens: it picks the brain
parts in focus (its Notebooks, Inbox, Board and About me entries, D30/D44) **and** which Workers
appear.

| Identity | Brain parts in focus | Workers that appear |
| --- | --- | --- |
| Developer ("I am a computer developer") | Dev projects' Boards, the Work notebook, procedural memory on how the person codes | **Builder** (today's Doer), **Reviewer**, later the PO |
| Parent | Family notebook, the School year board, About me as parent | None at first; a Planner when a need shows up |
| Personal | Personal notebooks | None at first |

This matches how human memory works: the context you are in decides which memories and which
skills come to mind (encoding specificity, Tulving and Thomson 1973; the working self, Markus and
Wurf 1987).

**Every agent is scoped to brain parts.** Whether it is connected through Claude, Codex or Muse, or
made by hand on the Agents page, an agent is a profile (D26) with:

- **an identity** (from its binding, never chosen by the agent itself; Keepers have none, Workers have
  one),
- **a scope**: which layers, memory types and memories or projects it may read and propose into
  (D25 part 2, with one new target kind, `type:<episodic|semantic|procedural>`),
- **skills**: approved procedural entries tagged for it (D25 part 3).

The effective right of a call stays the lowest of the person's role, the token's role, the
profile's scope and the identity's reach. A Keeper or a Worker can only narrow; none of them can
approve.

**Start with three agents.** Secretary, Librarian and Builder cover the Inbox, the Notebooks and
the dev Board. Add the next one only when a real, repeated need shows up, preferably when the
Consolidator's Digest suggests it (as with identities, D30).

## 4. How it fits what we already decided

Nothing here overturns an earlier decision. It names and orders work that was already planned.

| Decision | What it said | What this design adds |
| --- | --- | --- |
| D22 kind and trust | `kind` and trust are separate; only a person raises trust or changes kind | `memory_type` is a third field. Proposed rule: an agent may set it on its own proposed entries; on approved ones it only proposes |
| D25 profiles (open) | Scopes, skills and triggers per agent | Scope targets gain `type:`; skills come from procedural entries; Keepers are the first users of triggers |
| D26 identity | One profile per connected app | Keepers and Workers are profile templates (`kind` keeper or worker, was steward or worker) |
| D30, D42, D44 identities | An identity is a lens that only narrows | An identity also picks which Workers appear. Keepers run with no identity |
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
- The `claim_task` packet puts the active identity's approved procedural entries first, so a Builder
  starts with "how you work here".
- The web shows the type as a chip on each entry, and the person can change it.
- Tests: allowed and refused writes, a cross-workspace read, and the filter under an identity.

**Slice B: the Secretary triages the Inbox.**

1. The person says "triage my inbox" in any connected app, or a daily scheduled routine in their
   model does it.
2. The agent wears the Secretary profile and reads the Inbox's newest items
   (`search { layer: "short" }`).
3. For each item it calls `context` to see the person's identities, Notebooks, projects and rules, then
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

**Not in the slice:** the Librarian, the Consolidator, per-identity Workers, scopes (D25 part 2) and
triggers (D25 part 4).

## 6. Decided on 29 Nov (D54)

shammai answered all six open questions:

| Question | Decision |
| --- | --- |
| Who sets `memory_type` | The writing agent sets it on its own proposed entries. On approved entries it only proposes |
| Keepers across identities | Yes. Keepers run with no identity and see every identity, and they only propose |
| When an Inbox item gets its type | Both. At capture the agent suggests a type, and the server records the identity the agent wears (`capture_hat`, already built). That identity is the Secretary's first clue for where the item goes: something captured under the Parent identity goes to a Parent notebook unless the text says otherwise. The Secretary settles the type and the route when it runs |
| Renames | Stewards are **Keepers** and the Doer is the **Builder**, in the docs and on the Agents page. On the board, "Waiting to start" is **To do** and "Running" is **In progress** (built with D54) |
| Procedural entries as skills | An approved procedural entry tagged for a profile becomes that profile's skill directly. A skill that improves the Builder does not change the Parent's Workers. Shared learning across all agents comes later |
| Hebrew labels | Yes: אפיזודי, סמנטי, פרוצדורלי when the person's language is Hebrew |

**New: a debrief when a goal is done.** When the last task of a goal is done, the Coach (part 9; D54
first gave this to the Librarian) looks
back over it and proposes what is worth keeping: **procedural** lessons ("next time, do Y first")
tagged for the Worker that did the work, and **semantic** facts or decisions that came out of it.
This is an after-action review, and it is how episodes turn into know-how (Anderson 1982).
sky-brain never starts a run itself (hard rule 1), so it comes in two steps:

1. **Now:** the agent that reports the last task follows a book recipe, `goal-debrief`, in the
   same session. It reads the goal's events and reports, then proposes up to five lessons into the
   Inbox.
2. **Later, with triggers (D25 part 4):** `goal.finished` writes an activation for the Coach,
   which the person's scheduled routine picks up.

## 7. The architecture

The model adds no new service. Agents still run in the person's own models and reach one server
over MCP; the server stays plain code; Postgres stays the source of truth. New: the Keepers' daily
routine (another connected app, with no identity), the `memory_type` field, and scopes and skills on
agent profiles.

```mermaid
flowchart TB
  subgraph apps["Connected models (each app bound to a profile and an identity)"]
    cc["Claude Code<br/>Builder, dev identity"]
    cx["Codex<br/>Reviewer, dev identity"]
    ph["Claude on phone<br/>Parent identity"]
    rt["Daily routine<br/>Keepers, no identity"]
    you["You, on web and app<br/>approve and edit"]
  end
  subgraph server["sky-brain server: plain code, no LLM"]
    id["Identity<br/>binding gives profile and identity"]
    gk["Gatekeeper<br/>scope, identity reach, agents only propose"]
    rv["Retrieval<br/>identity lens, hybrid search, packet"]
    em["Embeddings<br/>the only model call"]
  end
  subgraph db["Postgres: the source of truth"]
    mem["Memories<br/>layer and identity"]
    ent["Entries<br/>kind, trust, identity, memory_type (new)"]
    brd["Board<br/>goals, tasks, events"]
    ag["Agents<br/>profiles, bindings, scopes, skills (new)"]
  end
  apps -- MCP and the book --> server
  server -- every query filtered by brain and identity --> db
```

The memory loop, from capture to skills:

```mermaid
flowchart LR
  cap["Capture<br/>agent under an identity"] --> inbox["Inbox<br/>type suggested"]
  inbox --> sec["Secretary<br/>settles type and route"]
  sec --> ok["You approve<br/>item by item"]
  ok --> nb["Notebooks<br/>facts and skills"]
  ok --> board["Board<br/>goal done"]
  board --> deb["Coach<br/>debrief"]
  deb -- lessons, proposed --> inbox
  nb -- procedural first, for that Worker only --> next["Next task<br/>skills in the packet"]
```

### The whole system

```mermaid
flowchart TB
  subgraph apps["Your apps and models: Keepers and Workers think here"]
    claude["Claude<br/>claude.ai, phone, Claude Code"]
    codex["Codex and others<br/>any MCP client, under an identity"]
    web["Web app (PWA)<br/>board, brain view, approvals"]
    dev["Your devices<br/>pull approved tasks (D20)"]
  end
  subgraph server["sky-brain server on Vercel: one Express app"]
    mcp["/mcp<br/>tools and the book"]
    api["/api/v1<br/>REST"]
    auth["/api/auth<br/>Better Auth, OAuth"]
    kernel["kernel<br/>who is calling, secret scan, scope"]
    memory["memory<br/>entries, packet, hybrid search"]
    board["board<br/>goals, tasks, projects"]
    appr["approvals<br/>requests, web push"]
  end
  pg[("Postgres + pgvector<br/>Self-memory, Long-term memory, Inbox, Board")]
  out["Outside services<br/>Perminister, embeddings, web push"]
  claude -- MCP + token --> mcp
  codex -- MCP + token --> mcp
  web -- HTTPS + session --> api
  dev -- run token --> api
  server -- SQL, filtered by workspace --> pg
  server -- HTTPS --> out
```

Every agent runs in the model the person connects. The server has no LLM except embeddings and
never starts a run (hard rule 1). Packages import only downward: kernel, memory, board, approvals
(docs/PACKAGES.md).

## 8. Showing it in the brain view

The brain view (D40) already has the split star brain, a panel per part and sparks for agents at
work. Recommended: a **Focus** mode on top of it, in the same constellation style. Mock (example
data): https://claude.ai/artifact/Mt4PRp3HWUkLpVag5LY5qc (copy in [brain-model/brain-focus.html](brain-model/brain-focus.html), screenshots beside it)

1. **Enter.** The part's panel gets a **Focus** button (a double-click does the same). The part
   flies to the middle and grows; the other three shrink to the corners and stay clickable.
2. **Types inside the part.** Its stars gather into three clusters, one per memory type, each with
   its own hue and label (Hebrew labels in Hebrew). On the Board the clusters are goals.
3. **Keepers on the inner orbit.** The part's Keeper circles close in as a bright star with its
   name: the Secretary around the Inbox, the Librarian around the Notebooks. About me shows "only
   you write here".
4. **Identities on the outer orbit.** Each identity is a coloured arc on a wider ring, with that identity's Workers
   on it as small stars with initials. A Worker working now sends a spark into the cluster it is
   writing to. An identity with no Workers in this part shows as a faint arc.
5. **Identity chips as the lens.** Picking an identity lights its arc and keeps only the stars it can reach
   bright, which shows that an identity only narrows.
6. **The panel follows the focus:** the Keeper (last run, proposals waiting), the Workers by identity,
   and counts per type.
7. **Leave** with Esc or Back. With reduced motion the orbits stand still; on a phone the orbits'
   detail moves to the sheet.
8. **Tabs in the panel** (D55): the part, Agents, and the agent you picked. A click on an agent
   opens its own tab with what it is doing now and its instructions (collapsible), so nothing
   needs scrolling.

## 9. Decided later on 29 Nov (D55)

**Names.** "About me" is shown as **Self-memory** and "Notebooks" as **Long-term memory**
(Hebrew: זיכרון עצמי, זיכרון לטווח ארוך). Earlier parts of this doc keep the old names; read them
with the new ones. The stored layer names do not change.

**The Librarian only sorts.** Its job is to file and keep long-term memory in order: type,
summary, tags, links, duplicates, stale entries. It does not debrief.

**A fourth Keeper, the Coach** (on the Board, no identity, proposes only):

1. **Debriefs finished goals.** Reads the goal's tasks, reports and events and proposes up to five
   lessons per Worker into the Inbox, procedural ones tagged for that Worker. The Librarian files
   the approved ones.
2. **Improves the other agents.** Weekly, it looks at how often each agent's proposals are
   approved or rejected, and the reasons people give. It proposes instruction changes as *old
   line, new line, evidence*. It never edits instructions itself; every change is an approval.
3. **Keeps or rolls back.** A change stays only if that agent's next five tasks do not get worse
   (approval rate, rework). Otherwise the Coach proposes the rollback. Every instruction version is
   kept.

Part 10 (D63) refines the numbers and signals in points 1 to 3 after research.

**Consolidator instructions** (recommended, build step 6): nightly, at most 30 entries a run;
replay recent episodes next to old entries; propose a semantic entry only when at least three
independent episodes agree (sources counted by lineage, so copies do not count twice); a lesson
seen twice becomes a procedural entry for its agent; a contradiction becomes a "still true?" card;
everything goes out as one Digest of at most ten cards.

**Identities and roles by asking.** The agent proposes the identity and the role it should take for the
session, and the person can tell any connected model to switch ("be the Librarian", "work as the
Builder under the Developer identity"). This extends D44. A bound app keeps its fixed identity and role, and
a role never adds rights (D26).

**Pick from a menu.** At the start of a session the agent can show a short menu: each identity with its
Workers, plus the Keepers (no identity). It marks the one it suggests; the person picks one or names
another. The menu comes from the person's own identities and agent profiles, so a new identity (like Spouse)
and its Workers appear by themselves. After the pick the agent loads that role's instructions and
skills and that identity's part of the brain. A bound app skips the menu.

**Open:** deep research on agent self-improvement (Reflexion, Voyager's skill library, ExpeL,
DSPy prompt optimization, after-action reviews) before the Coach is built.

## 10. The Coach after research (D63)

A deep research round ([COACH-RESEARCH.md](COACH-RESEARCH.md)) found that agents get better from
small changes backed by outside signals, and worse from big rewrites, self-graded lessons and
decisions made on a handful of tasks. shammai agreed to three changes to part 9:

1. **At most 2 lessons per Worker per goal**, each "when X, do Y" with outside evidence; zero is a
   normal answer. Debriefs cover successes too, with four questions: what was meant, what
   happened, why, what next.
2. **Learn from rejections with reasons, redone or failed tasks and comments**, not from the
   approval rate (people approve most of what they see). An instruction change needs at least two
   independent signals, and an agent has at most one change being checked at a time.
3. **Check a change after 5, 10 and 20 tasks.** Five tasks cannot show a change helped; the Coach
   proposes the rollback only when redoing clearly rose, and at once when the person says the
   change made things worse.

The Coach never grades its own proposals, never counts them as evidence, and never proposes
changes to its own instructions or to anyone's rights. Later steps from the research, not built
yet: an instruction version on every task, a server check that refuses whole rewrites, a rework
count per version, and replaying past tasks on another model before a big change.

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
