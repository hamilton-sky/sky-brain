// The Keepers page: the heartbeat, each Keeper's mode and schedule, and its jobs. The routine
// people paste into Claude stays English: an agent reads it, not the page.
import type { MessageCatalog } from "panel-frame-ui";

export const keepers = {
  "keepers.heartbeat": "Heartbeat",
  "keepers.never": "Never",
  "keepers.stale": "Stale",
  "keepers.healthy": "Healthy",
  "keepers.notSetUp": "Not set up yet",
  "keepers.staleSince": "Last check-in {when}: it may have stopped",
  "keepers.checkedIn": "Checked in {when}",
  "keepers.heartbeatAbout":
    "{status}. A routine in Claude checks in four times a day, and runs the jobs that are due.",
  "keepers.setUp": "Set up the heartbeat",
  "keepers.setUpBody":
    "Make a scheduled task in Claude (claude.ai or Claude Code) with the sky-brain connector that runs at 03:05, 08:05, 13:05 and 18:05, and paste this as its prompt.",
  "keepers.copy": "Copy",
  "keepers.modeLabel": "{name} mode",
  "keepers.mode.ask": "Ask me",
  "keepers.mode.auto": "On its own",
  "keepers.mode.off": "Off",
  "keepers.modeHint.ask":
    "Each run waits for your Approve here. You get at most 3 alerts a day, none at night.",
  "keepers.modeHint.auto":
    "Runs without asking. It still only proposes: every change comes to you as an approval.",
  "keepers.modeHint.off": "Never runs, and nothing is queued for it.",
  "keepers.edit": "Edit",
  "keepers.pause": "Pause",
  "keepers.resume": "Resume",
  "keepers.lastRun": "Last run",
  "keepers.nextRun": "Next run",
  "keepers.notPlanned": "Not planned",
  "keepers.whenWork": "When there is work",
  "keepers.ready": "Ready",
  "keepers.readyCount": {
    one: "1 approved, for the next check-in",
    other: "{count} approved, for the next check-in",
  },
  "keepers.approve": "Approve",
  "keepers.skip": "Skip",
  "keeper.secretary.job":
    "Types and routes new Inbox items, then sends you one approval.",
  "keeper.librarian.job":
    "Files what you keep, and done goals, into Long-term memory.",
  "keeper.coach.job":
    "Debriefs finished goals and proposes better instructions for each agent.",
  "keeper.consolidator.job":
    "Turns recent episodes into facts and habits: your nightly Digest.",
  "keeperState.on": "On",
  "keeperState.ask": "Asks you first",
  "keeperState.paused": "Paused",
  "keeperState.off": "Off",
  "keeperState.not-on": "Not turned on",
  "jobs.title": "Jobs",
  "jobs.waiting": "{count} waiting for you",
  "jobs.queued": "{count} queued",
  "jobs.running": "{count} running",
  "jobs.done": "{count} done",
  "jobs.failed": "{count} failed",
  "schedule.runs": "Runs",
  "schedule.every": "Every",
  "schedule.at": "At",
  "schedule.days": "Days",
  "schedule.kind.hourly": "Every few hours",
  "schedule.kind.daily": "Daily",
  "schedule.kind.weekly": "Weekly",
  "schedule.kind.none": "Only when there is work",
  "schedule.hours": { one: "hour", other: "{count} hours" },
  "schedule.pickDay": "Pick at least one day.",
  "schedule.preview": "{text} ({zone}).",
  "schedule.previewNext": "{text}. Next: {when} ({zone}).",
  "schedule.text.none": "Only when there is work",
  "schedule.text.hourly": { one: "Every hour", other: "Every {count} hours" },
  "schedule.text.daily": "Daily at {at}",
  "schedule.text.weekly": "{days} at {at}",
  "schedule.text.everyDay": "Every day",
} as const satisfies MessageCatalog;
