// The brain view, Focus mode and the layer pages: what each part is, who works in it, what moves
// between the parts. Entry and goal titles stay as written.
import type { MessageCatalog } from "panel-frame-ui";

export const brain = {
  "partAbout.core":
    "Who you are: languages, values, how you like to work. Only you write here, and every agent reads it first.",
  "partAbout.work":
    "What is being done now: goals, their tasks and their documents. When a goal closes, what is worth keeping becomes lessons in the Inbox.",
  "partAbout.short":
    "Where new things land, from agents and from you. Items fade after 30 days unless you keep them.",
  "partAbout.long":
    "What lasts: decisions, facts and lessons you kept. A kept note points back to where it came from.",
  "entryKind.fact": "fact",
  "entryKind.decision": "decision",
  "entryKind.hypothesis": "hypothesis",
  "entryKind.observation": "observation",
  "entryKind.external": "external",
  "brain.title": "Your brain",
  "brain.canvas":
    "Your brain made of stars, split into Self-memory in the middle, the Board in front, the Inbox below and the Long-term memory behind. Use the arrow keys to move between parts.",
  "brain.focusTitle": "Focus: {part}",
  "brain.focusHint":
    "Keepers circle the part; each identity is an arc with its Workers. Esc goes back.",
  "brain.splitHint":
    "Click a part, or use the arrow keys. Double-click to focus. Arrows show what is moving now; coloured sparks are agents working.",
  "brain.opening": "Opening…",
  "brain.parts": "Parts of the brain",
  "brain.readingAgents": "Reading your agents…",
  "brain.count.work": { one: "{n} goal", other: "{n} goals" },
  "brain.count.short": "{n} new",
  "brain.count.core": "{n} about you",
  "brain.count.long": { one: "{n} note", other: "{n} notes" },
  "brain.cameFrom": "Came from {part}",
  "brain.keptIn": "Kept in {part}",
  "brain.wrote": {
    one: "Wrote 1 here, last {when}",
    other: "Wrote {count} here, last {when}",
  },
  "brain.workingOn": "Working on “{task}”",
  "brain.goalDraft": "goal · draft, waiting for you",
  "brain.goalDone": {
    one: "goal · {done} of 1 task done",
    other: "goal · {done} of {count} tasks done",
  },
  "brain.coreAgents":
    "Every connected agent reads Self-memory first. None can write it: only you.",
  "brain.noAgents": "No agent has written here yet.",
  "brain.workingHere": "working here now",
  "brain.pick": "Pick a part of the brain",
  "brain.reading": "Reading your brain…",
  "brain.intro":
    "Each part is one layer of your memory. Click a part, or its name below the brain, to see which agents work in it and what it holds. Click an item to go there.",
  "brain.moving": "Moving now",
  "brain.zoom": "Zoom into this part",
  "brain.focus": "Focus",
  "brain.waiting": "{count} waiting for you",
  "brain.askedYou": "Agents asked you to approve these",
  "brain.review": "Review",
  "brain.agentsHere": "Agents in this part",
  "brain.holds": "What it holds",
  "brain.search": "Search {part}",
  "brain.noMatch": "Nothing in {part} matches “{query}”.",
  "brain.empty": "{part} is empty.",
  "brain.open": "Open {part}",
  "brain.openBoard": "Open the Board",
  "brain.sheetDown": "Show the brain",
  "brain.sheetUp": "Show more of the panel",
  "brain.wholeBrain": "Whole brain",
  "flow.0": "every agent reads it first",
  "flow.1": "context for each task",
  "flow.2": "lessons when a task ends",
  "flow.3": "kept, or Consolidator at night",
  "flow.4": "you keep facts about you",
  "flowLive.0": { one: "read for 1 task", other: "read for {count} tasks" },
  "flowLive.1": {
    one: "context for 1 task",
    other: "context for {count} tasks",
  },
  "flowLive.2": { one: "1 new lesson", other: "{count} new lessons" },
  "flowLive.3": {
    one: "1 note waits for you",
    other: "{count} notes wait for you",
  },
  "flowLive.4": {
    one: "1 fact waits for you",
    other: "{count} facts wait for you",
  },
  "focus.keeper": "Keeper",
  "focus.worker": "Worker",
  "focus.newestGoals": "Newest goals",
  "focus.byType": "What it holds, by memory type",
  "focus.nothing": "Nothing here yet.",
  "focus.keepersHere": "Keepers of this part",
  "focus.coreKeepers":
    "None: only you write Self-memory, and every agent reads it first.",
  "focus.noKeeper":
    "No Keeper yet. Add one from a template on the Agents page.",
  "focus.workers": "Workers, by identity",
  "focus.noIdentities": "No identities yet. Make one on the Agents page.",
  "focus.coreWorkers": "Workers read Self-memory but never write it.",
  "focus.noWorkers": "No Workers under this identity.",
  "focus.pickAgent":
    "Click a Keeper on the inner orbit or a Worker on an identity to see it here.",
  "focus.keeperOf": "Keeper of {part}, no identity",
  "focus.keeperOfBrain": "Keeper of the brain, no identity",
  "focus.workerUnder": "Worker under {identity}",
  "focus.workerNone": "Worker, no identity yet",
  "focus.workingNow": "working now",
  "focus.doingNow": "Doing now",
  "focus.idle": "Not holding a task.",
  "focus.proposalsWait": {
    one: "1 of its proposals waits for you.",
    other: "{count} of its proposals wait for you.",
  },
  "focus.instructions": "Instructions ({count})",
  "focus.instructionsSkills": "Instructions ({count} + {skills} skills)",
  "focus.noTemplate":
    "No template, so no fixed lines: only the skills you approve.",
  "focus.panel": "Focus panel",
  "focus.agents": "Agents",
  "focus.agent": "Agent",
  "focus.noAgents":
    "No agents yet. Add Keepers and Workers on the Agents page.",
  "focus.canvas":
    "{part} in focus: its memory types as clusters, its Keepers on the inner orbit and each identity's Workers on the outer orbit. The panel lists the same.",
  "focus.onlyYou": "Only you write here",
  "focus.noKeeperHere": "No Keeper here yet: add one on the Agents page",
  "focus.noWorkersHere": "{identity} · no Workers here",
  "focus.tasks": { one: "1 task", other: "{count} tasks" },
  "focus.newCount": "{count} new",
  "focus.keptCount": "{count} kept",
  "focus.lens": "Identity lens",
  "focus.allIdentities": "All identities",
  "layer.coreEmpty":
    "Facts and rules about you that you keep from the Inbox show up here.",
  "layer.empty": "What agents and you save shows up here.",
  "layer.noMatch": "Nothing matches “{query}”",
  "layer.isEmpty": "{part} is empty",
  "book.title": "Book",
  "book.description":
    "How your agents are taught to use your brain: the same chapters they read.",
  "book.chapters": "Chapters",
} as const satisfies MessageCatalog;
