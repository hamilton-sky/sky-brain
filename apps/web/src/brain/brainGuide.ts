// What each part of the brain is, in the words of the sign-in page: the kind of memory, where it
// sits, the facts that set it apart, and the part of a person's own brain it copies. The brain
// view shows it whole on "About your brain" and per part when one is picked.
import type { Part } from "./brainData.ts";

export interface PartGuide {
  /** The kind of memory and where it sits in the drawing. */
  kind: string;
  say: string;
  facts: [string, string][];
  example: string;
  /** The part of a person's brain it works like, and how. */
  head: string;
  headText: string;
}

export const ABOUT_BRAIN =
  "sky-brain keeps what matters to you in four parts of memory, like your own brain. Claude, Codex and your other agents read from it and propose what to remember. You decide what stays.";

export const ABOUT_RINGS =
  "The closer to the centre, the more active the memory is right now. New notes land in the Inbox, what you keep moves out to your Long-term memory, and the Board pulls in what a task needs. Self-memory sits in the middle and shapes all of it.";

export const PART_GUIDE: Record<Part, PartGuide> = {
  core: {
    kind: "Core memory · the centre",
    say: "Who you are, how you like to work, and the rules your agents must follow. Small, and loaded into every task.",
    facts: [
      ["How many", "Exactly one per person"],
      ["Who writes", "Only you"],
      ["Fades?", "Never"],
    ],
    example:
      "“Prefers short answers. Writes in Hebrew and English. Never push to main without asking.”",
    head: "Your sense of self",
    headText:
      "Deep along the middle of the brain, a network keeps track of who you are. It is part of everything you think about, so here it sits at the centre and lights up every task.",
  },
  work: {
    kind: "Working memory · the front",
    say: "The goals and tasks you are working on now, plus the notes agents share while they do them. Like a blackboard in the room.",
    facts: [
      ["How many", "One per project"],
      ["Who writes", "Agents and people, per goal and task"],
      ["Fades?", "Cleared when the goal closes"],
    ],
    example:
      "Goal “Launch the sign-in page” with its tasks, who holds each one, and their notes.",
    head: "The prefrontal cortex",
    headText:
      "Behind your forehead, the front of the brain holds what you are doing right now and keeps you on task. When the task is done, it lets go.",
  },
  short: {
    kind: "Short-term memory · deep inside",
    say: "Fresh notes from today and this week. Anyone can drop things here; agent notes arrive as proposed. The Secretary sorts what lands.",
    facts: [
      ["How many", "Many, one by default"],
      ["Who writes", "Anyone; agents land as proposed"],
      ["Fades?", "Yes, unless used or kept"],
    ],
    example: "“Zakai said Nanogres now has pgvector 0.8.1.”",
    head: "The hippocampus",
    headText:
      "Two small curled shapes deep in each side of the brain take in new experiences and hold them for a while. Later, mostly during sleep, the brain decides what to keep.",
  },
  long: {
    kind: "Long-term memory · the outer brain",
    say: "What is worth keeping: decisions, facts and lessons, by memory type (episodic, semantic, procedural). The Librarian sorts it; search finds it by words and by meaning.",
    facts: [
      ["How many", "Many, one by default"],
      ["Who writes", "Agents propose, you approve"],
      ["Fades?", "Never"],
    ],
    example:
      "Decision: “Host everything on Vercel, keep Express.” With why, and who decided.",
    head: "The cortex",
    headText:
      "Lasting memories are spread across the brain's folded outer layer, linked to each other. That is why one memory can bring back another.",
  },
};
