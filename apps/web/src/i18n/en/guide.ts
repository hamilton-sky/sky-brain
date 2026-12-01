// The About page: the brain whole, and a guide to each part in the words of the sign-in page.
import type { MessageCatalog } from "panel-frame-ui";

export const guide = {
  "about.title": "About your brain",
  "about.brain":
    "sky-brain keeps what matters to you in four parts of memory, like your own brain. Claude, Codex and your other agents read from it and propose what to remember. You decide what stays.",
  "about.rings":
    "The closer to the centre, the more active the memory is right now. New notes land in the Inbox, what you keep moves out to your Long-term memory, and the Board pulls in what a task needs. Self-memory sits in the middle and shapes all of it.",
  "about.canvas":
    "Your brain made of stars. Split, it shows Self-memory in the middle, the Board in front, the Inbox below and the Long-term memory behind.",
  "about.hide": "Hide",
  "about.connections": "Connections",
  "about.showParts": "Show its parts",
  "about.showAs": "Show the parts as",
  "about.cards": "Cards",
  "about.table": "Table",
  "about.connect": "How the parts connect",
  "about.example": "Example:",
  "about.inHead": "In your head: {head}.",
  "about.fact": "Fact",
  "about.kind": "Kind",
  "about.holds": "What it holds",
  "about.exampleRow": "Example",
  "about.inHeadRow": "In your head",
  "guide.howMany": "How many",
  "guide.whoWrites": "Who writes",
  "guide.fades": "Fades?",
  "guide.core.kind": "Core memory · the centre",
  "guide.core.say":
    "Who you are, how you like to work, and the rules your agents must follow. Small, and loaded into every task.",
  "guide.core.howMany": "Exactly one per person",
  "guide.core.whoWrites": "Only you",
  "guide.core.fades": "Never",
  "guide.core.example":
    "“Prefers short answers. Writes in Hebrew and English. Never push to main without asking.”",
  "guide.core.head": "Your sense of self",
  "guide.core.headText":
    "Deep along the middle of the brain, a network keeps track of who you are. It is part of everything you think about, so here it sits at the centre and lights up every task.",
  "guide.work.kind": "Working memory · the front",
  "guide.work.say":
    "The goals and tasks you are working on now, plus the notes agents share while they do them. Like a blackboard in the room.",
  "guide.work.howMany": "One per project",
  "guide.work.whoWrites": "Agents and people, per goal and task",
  "guide.work.fades": "Cleared when the goal closes",
  "guide.work.example":
    "Goal “Launch the sign-in page” with its tasks, who holds each one, and their notes.",
  "guide.work.head": "The prefrontal cortex",
  "guide.work.headText":
    "Behind your forehead, the front of the brain holds what you are doing right now and keeps you on task. When the task is done, it lets go.",
  "guide.short.kind": "Short-term memory · deep inside",
  "guide.short.say":
    "Fresh notes from today and this week. Anyone can drop things here; agent notes arrive as proposed. The Secretary sorts what lands.",
  "guide.short.howMany": "Many, one by default",
  "guide.short.whoWrites": "Anyone; agents land as proposed",
  "guide.short.fades": "Yes, unless used or kept",
  "guide.short.example": "“Zakai said Nanogres now has pgvector 0.8.1.”",
  "guide.short.head": "The hippocampus",
  "guide.short.headText":
    "Two small curled shapes deep in each side of the brain take in new experiences and hold them for a while. Later, mostly during sleep, the brain decides what to keep.",
  "guide.long.kind": "Long-term memory · the outer brain",
  "guide.long.say":
    "What is worth keeping: decisions, facts and lessons, by memory type (episodic, semantic, procedural). The Librarian sorts it; search finds it by words and by meaning.",
  "guide.long.howMany": "Many, one by default",
  "guide.long.whoWrites": "Agents propose, you approve",
  "guide.long.fades": "Never",
  "guide.long.example":
    "Decision: “Host everything on Vercel, keep Express.” With why, and who decided.",
  "guide.long.head": "The cortex",
  "guide.long.headText":
    "Lasting memories are spread across the brain's folded outer layer, linked to each other. That is why one memory can bring back another.",
} as const satisfies MessageCatalog;
