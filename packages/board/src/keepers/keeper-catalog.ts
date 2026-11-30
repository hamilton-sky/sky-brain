// What each Keeper's jobs say (D60, D65). Every line here is fixed server text with ids only,
// never anything an agent wrote, which is why a job can be pinned without the person reading it.
import type { KeeperSlug } from "@sky-brain/shared/keeper-schedule";

export const KEEPERS_PROJECT = { slug: "keepers", name: "Keepers" } as const;

export const KEEPER_NAMES: Record<KeeperSlug, string> = {
  secretary: "Secretary",
  librarian: "Librarian",
  coach: "Coach",
  consolidator: "Consolidator",
};

/** Each Keeper's standing goal, and the pseudo-path its jobs lock so two never run at once. */
export const STANDING: Record<
  KeeperSlug,
  { title: string; body: string; lock: string }
> = {
  secretary: {
    title: "Secretary: triage the Inbox",
    body: "The Secretary's jobs wait here (recipe triage-inbox): it types and routes new Inbox items and sends you one approval. It only proposes. Choose Ask me, On its own or Off on the Schedules page.",
    lock: "sky-brain:inbox",
  },
  librarian: {
    title: "Librarian: file into Long-term memory",
    body: "The Librarian's jobs wait here (recipes sort-long-term and file-goal): it proposes the type, summary, links and notebook for what you keep. It only proposes. Choose Ask me, On its own or Off on the Schedules page.",
    lock: "sky-brain:long-term",
  },
  coach: {
    title: "Coach: debrief goals and improve agents",
    body: "The Coach's jobs wait here (recipes goal-debrief and coach-instructions): it proposes lessons from finished goals and better instructions for each agent. It only proposes. Choose Ask me, On its own or Off on the Schedules page.",
    lock: "sky-brain:coach",
  },
  consolidator: {
    title: "Consolidator: the nightly digest",
    body: "The Consolidator's jobs wait here (recipe consolidate): it turns recent episodes into facts and habits and sends you one Digest. It only proposes. Choose Ask me, On its own or Off on the Schedules page.",
    lock: "sky-brain:consolidate",
  },
};

export interface KeeperJob {
  keeper: KeeperSlug;
  title: string;
  body: string;
  /** Ids the job is about (`goal:<id>`). Two jobs with the same title and body are the same. */
  refs: string[];
}

const DONE =
  "Report this task done with the approval id as proof, or a summary when nothing needed a change.";

/** The Inbox job: one waiting job covers every new item, so it carries no ids. */
export const TRIAGE_INBOX: KeeperJob = {
  keeper: "secretary",
  title: "Triage the new Inbox items",
  body: `Follow the book recipe triage-inbox as the Secretary (role secretary): read the newest Inbox items, give each a memory type and a route, and send one request_approval with save_to and memory_type per item. ${DONE}`,
  refs: [],
};

/** The Long-term job after the person kept items there, or on its schedule. */
export const SORT_LONG_TERM: KeeperJob = {
  keeper: "librarian",
  title: "File the entries just kept in Long-term memory",
  body: `Follow the book recipe sort-long-term as the Librarian (role librarian), starting with the newest Long-term entries: check each one's type, summary and links, and propose fixes in one request_approval. Never delete. ${DONE}`,
  refs: [],
};

export const COACH_WEEKLY: KeeperJob = {
  keeper: "coach",
  title: "Weekly review of the agents' instructions",
  body: `Follow the book recipe coach-instructions as the Coach (role coach): learn from this week's rejections, redone tasks and comments (not the approval rate), propose at most one instruction change per agent as a procedural entry, and check earlier changes after 5, 10 and 20 tasks. ${DONE}`,
  refs: [],
};

export const CONSOLIDATE: KeeperJob = {
  keeper: "consolidator",
  title: "Nightly consolidation: the Digest",
  body: `Follow the book recipe consolidate as the Consolidator (role consolidator): replay recent Inbox episodes next to Long-term memory and send one request_approval of at most 10 items. Keep every episode. ${DONE}`,
  refs: [],
};

/** The job a Keeper's schedule queues when a slot is due. */
export const SCHEDULED: Record<KeeperSlug, KeeperJob> = {
  secretary: TRIAGE_INBOX,
  librarian: SORT_LONG_TERM,
  coach: COACH_WEEKLY,
  consolidator: CONSOLIDATE,
};

const short = (text: string) => text.slice(0, 200);

/** The job the "Send to long-term memory" button, or a finished goal, queues. */
export function fileGoalJob(goal: { id: string; title: string }): KeeperJob {
  return {
    keeper: "librarian",
    title: short(`File the done goal in Long-term memory: ${goal.title}`),
    body: `Follow the book recipe file-goal as the Librarian (role librarian) for goal ${goal.id}: read it with get_goal, capture one summary of what was done and learned, and send one request_approval with the part of Long-term memory (save_to) and memory_type you propose; once it is kept, ask to archive the done goals (recipe archive-done-goals). ${DONE}`,
    refs: [`goal:${goal.id}`],
  };
}

/** The Coach's debrief of a goal whose last task is done. */
export function debriefGoalJob(goal: { id: string; title: string }): KeeperJob {
  return {
    keeper: "coach",
    title: short(`Debrief the finished goal: ${goal.title}`),
    body: `Follow the book recipe goal-debrief as the Coach (role coach) for goal ${goal.id}: read it with get_goal and propose at most 2 lessons per Worker, tagged for that Worker, in one request_approval. ${DONE}`,
    refs: [`goal:${goal.id}`],
  };
}
