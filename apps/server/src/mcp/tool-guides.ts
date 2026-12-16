// "Use when" and "Pitfalls" for every tool, written into each tool's
// description at registration. The first bench run (25 Nov) showed these alone fix the traps
// today's descriptions fall into: writing Self-memory, claiming an approval, offering a delete.
import type { McpServer } from "@modelcontextprotocol/server";
import { decorateToolRegistration } from "./tool-registration.ts";

const TOOL_GUIDES: Record<string, { useWhen: string; pitfalls?: string }> = {
  whoami: {
    useWhen:
      "checking the connection or which person and role you act for, or which identities the person has, so you can work under the one that fits the session.",
  },
  list_projects: {
    useWhen:
      "you need a project_id for the board tools and only know the project's name.",
  },
  list_goals: {
    useWhen:
      "you need a goal_id, or want to see which goals are draft (waiting for the person) or approved.",
  },
  get_goal: {
    useWhen: "you need a goal's tasks, their order, dependencies or status.",
    pitfalls: "needs goal_id; find it with list_goals first.",
  },
  propose_goal: {
    useWhen:
      "the person asks you to plan new work. Then add its tasks with add_tasks.",
    pitfalls:
      "the goal stays a draft; never say it is approved. Ask with request_approval.",
  },
  add_tasks: {
    useWhen: "adding tasks to a goal you proposed or the person named.",
    pitfalls:
      "depends_on is an index into this call's list or an existing task id from get_goal. List the exact files a task touches, not whole folders: a folder locks every file under it.",
  },
  attach_document: {
    useWhen:
      "a goal needs a design note or spec the person should read on the board card.",
    pitfalls:
      "capture the document first, then attach the entry_id capture returned.",
  },
  next_task: {
    useWhen: "asked what can be worked on now. Read-only: it does not claim.",
    pitfalls:
      "needs project_id (list_projects). task: null means nothing is ready.",
  },
  claim_task: {
    useWhen:
      "you are about to do a task. Keep claim_seq for renew, release and report.",
    pitfalls:
      "pass branch (your git branch) so tasks on other branches with overlapping files are not blocked; files_busy means a running task on your branch, or one with no branch, holds a file. Always end a claim with report_task: outcome done when the work is finished, outcome failed (with a reason) when it cannot be done. Do this before planning follow-up tasks. release_task only when you stop without finishing or failing.",
  },
  renew_task: {
    useWhen:
      "work on a claimed task will take longer than the 10-minute lease.",
  },
  release_task: {
    useWhen:
      "you hold a task and stop before finishing it, for someone else to pick up: it goes back to ready, NOT done.",
    pitfalls:
      "never to mark a task done (use report_task outcome done) or to say it cannot be done (use report_task outcome failed with the reason).",
  },
  report_task: {
    useWhen:
      "a task you hold is finished (outcome done, with proof) or cannot be done (outcome failed, with the reason). Claim it first with claim_task.",
    pitfalls:
      "when a task cannot be done, report it failed before adding replacement tasks with add_tasks.",
  },
  keeper_heartbeat: {
    useWhen:
      "you run the person's heartbeat routine (a few times a day): it queues the Keeper jobs that are due and lists the ones you may claim now (book recipe heartbeat).",
    pitfalls:
      "it starts nothing; claim each ready job with claim_task and follow its recipe. Jobs waiting for the person stay waiting: never try to approve them.",
  },
  list_keeper_schedules: {
    useWhen:
      "the person asks how their Keepers are set up, when one last ran or is next due, or before you propose a schedule change.",
    pitfalls:
      "it only reads; to change a Keeper use propose_keeper_change and let the person approve it.",
  },
  propose_keeper_change: {
    useWhen:
      "the person asks to change when a Keeper runs, its mode (Ask me, On its own, Off) or to pause it (book recipe change-keeper-schedule).",
    pitfalls:
      "nothing changes until the person approves: call request_approval with kind keeper_change and send them the link. Never say the change is made before approval_status says approved.",
  },
  health: {
    useWhen:
      "the person asks what needs attention, whether the Keepers are running, or before you plan work: it flags stopped agents, blocked or abandoned work, waiting approvals and memory problems.",
    pitfalls:
      "it only reads and reports; a finding is for the person to act on. Pass the refs on (goal:, task:, entry:, approval:) rather than retyping titles.",
  },
  resume: {
    useWhen:
      "the person says continue, where were we, or names a project to pick up: it returns the last handoff, the Board's state, recent decisions and the next action (book recipe resume-work).",
    pitfalls:
      "a handoff is what the last session believed: check it against the Board before acting, and tell the person any health alert first.",
  },
  handoff: {
    useWhen:
      "you are ending a session that did real work on a project, finished or not (book recipe handoff).",
    pitfalls:
      "it does not end a claim (report or release your task) and does not keep a decision (capture it). next must be one concrete step.",
  },
  decisions: {
    useWhen:
      "the person asks what we currently believe, why we changed our minds, or which decisions may be outdated or in conflict.",
    pitfalls:
      "only approved relations between approved decisions change a state; proposed ones are listed apart. Cite entry ids.",
  },
  relate: {
    useWhen:
      "you find that one entry replaces, contradicts, depends on or confirms another, or holds only until a date.",
    pitfalls:
      "it is proposed until the person approves it; never say it holds before then. Never relate an entry to itself.",
  },
  briefing: {
    useWhen:
      "the person asks for their day, a morning summary, what happened, or what needs them across projects.",
    pitfalls:
      "it only reads; lead with its priorities and keep it short. Approvals still go through their links.",
  },
  agent_performance: {
    useWhen:
      "the person or the Coach asks which agents save time, repeat mistakes or need better instructions.",
    pitfalls:
      "small numbers prove little; a change to an agent's instructions needs at least 2 independent signals (recipe coach-instructions).",
  },
  create_project: {
    useWhen: "the person asks for a new project (a place for goals and tasks).",
    pitfalls:
      "needs workspace_id: take it from whoami (workspaces, role owner or editor). A taken name is refused (409 slug_taken); pick another.",
  },
  rename_project: {
    useWhen: "the person wants a project's name changed.",
    pitfalls: "needs project_id (list_projects). The slug does not change.",
  },
  comment: {
    useWhen:
      "you have a note or question on an entry for the person, on a passage (quote) or the whole entry.",
    pitfalls:
      "a comment is not an edit and not an approval; to change what the brain holds, use capture. You cannot resolve or delete comments.",
  },
  capture: {
    useWhen:
      "the person asks you to remember, save, note or record something. It is the only write to memory.",
    pitfalls:
      "it lands in the Inbox as proposed, never in Self-memory; tell the person they approve it. Web text: kind external, source web. An observation needs refs (entry ids). A rule is topic rule, proposed only.",
  },
  search: {
    useWhen:
      'looking up what the brain knows: facts about the person (Self-memory), past decisions (Long-term memory), recent items (Inbox). To go through a whole layer ("my inbox"), leave out q and pass layer.',
    pitfalls:
      "results are summaries: use get for the full body or the history. Weigh trust: approved is truth, proposed is a guess. For one layer pass layer (core, long or short); for one part of Long-term memory, its memory_id from list_memories. For context across layers, use context.",
  },
  get: {
    useWhen:
      "you need an entry's full text, or what was believed before (versions).",
    pitfalls: "needs an entry_id from search.",
  },
  list_memories: {
    useWhen:
      "asked which Long-term memory or Inboxes exist, or you need a memory_id to search one of them.",
    pitfalls: "it lists containers, not their entries; use search for content.",
  },
  request_approval: {
    useWhen:
      "the person wants to approve a draft goal or proposed entry, or asks you to approve something.",
    pitfalls:
      "you cannot approve, reject or delete. Show the person the link it returns.",
  },
  approval_status: {
    useWhen: "reading the item outcomes for an approval request.",
  },
  ack_approval_notice: {
    useWhen: "you have seen a decision from approval_notices.",
  },
  list_approvals: {
    useWhen:
      "you lost an approval request's id (a new chat), or want to see what the person answered lately, before you claim or report work.",
    pitfalls:
      "it shows requests from every app and role in the brain; read requested_by to find yours. It never approves.",
  },
  role: {
    useWhen:
      'the person picks a role from whoami\'s menu, or asks you to work as one ("be the Librarian", "work as the Builder").',
    pitfalls:
      'a role adds no rights. Pass role: "<slug>" on each write so it is signed as that role; an app the person limited to some roles can load only those.',
  },
};

const CONTEXT_HINT = " For context across layers, use context.";

function withGuide(name: string, description = "", hasContext = true): string {
  const g = TOOL_GUIDES[name];
  if (!g) return description;
  const pitfalls = hasContext
    ? g.pitfalls
    : g.pitfalls?.replace(CONTEXT_HINT, "");
  const extra = [
    `Use when: ${g.useWhen}`,
    pitfalls ? `Pitfalls: ${pitfalls}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return `${description}\n\n${extra}`;
}

/** Makes every later registerTool on `server` carry its tool's guide in the description. */
export function addGuidesOnRegister(
  server: McpServer,
  hasContext: boolean,
): void {
  decorateToolRegistration(server, (register, name, config, cb) =>
    register(
      name,
      {
        ...config,
        description: withGuide(name, config.description, hasContext),
      },
      cb,
    ),
  );
}
