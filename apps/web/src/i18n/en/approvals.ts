// Approvals (D31, D72): the request cards, their items and choices, Approve all, and alerts.
import type { MessageCatalog } from "panel-frame-ui";

export const approvals = {
  "approval.proposalDetails": "Proposal details",
  "approval.repeated": "{count} matching requests",
  "approval.conflict": "Conflicts with an approved decision",
  "approval.previous": "Previous text",
  "approval.proposed": "Proposed text",
  "approval.removed": "Removed",
  "approval.added": "Added",
  "approval.wholeRequest":
    "These buttons apply to all {count} items in this request.",
  "approval.backToChat":
    "You can go back to the chat; the agent will see the answer.",
  "approval.pick": "Pick something",
  "approval.approveAll": {
    one: "Approve all 1 item",
    other: "Approve all {count} items",
  },
  "approval.rejectItems": {
    one: "Reject 1 item",
    other: "Reject {count} items",
  },
  "approval.approveN": "Approve {count}",
  "approval.rejectN": "Reject {count}",
  "approval.approveReject": "Approve {approve}, reject {reject}",
  "approval.sendFailed":
    "{failed} of {total} could not be sent (expired or changed). The rest are done.",
  "approval.allLabel": "Approve all",
  "approval.waiting": {
    one: "1 request waiting",
    other: "{count} requests waiting",
  },
  "approval.untick": "Untick what you don't want; it stays as it is.",
  "approval.sending": "Sending…",
  "approval.none": "Nothing waiting",
  "approval.noneHint":
    "When an agent asks you to approve something, it shows up here.",
  "approval.status.pending": "Waiting for you",
  "approval.status.approved": "Done",
  "approval.status.rejected": "Rejected",
  "approval.status.expired": "Expired: ask the agent again",
  "approval.status.superseded":
    "Something changed since it was asked: nothing was applied",
  "approval.outcome.approved": "Approved",
  "approval.outcome.rejected": "Rejected",
  "approval.outcome.skipped": "Left as it was",
  "approval.outcome.archived": "Archived",
  "approval.outcome.keptOnBoard": "Kept on the Board",
  "approval.already.approved": "Already approved",
  "approval.already.rejected": "Already rejected",
  "approval.already.skipped": "Already left as it was",
  "approval.already.archived": "Already archived",
  "approval.already.keptOnBoard": "Already kept on the Board",
  "approval.target.core": "Who you are; only you write here",
  "approval.target.long": "Long-term memory: what lasts",
  "approval.target.short": "Inbox: stays here and fades",
  "approval.approveItem": 'Approve "{title}"',
  "approval.kind.archive": "Archive",
  "approval.kind.goal": "Goal",
  "approval.kind.keeper": "Keeper",
  "approval.kind.memory": "Memory",
  "approval.inPart": "in {part}",
  "approval.changed": "changed since it was asked",
  "approval.saveTo": "Save to",
  "approval.retype": "Already kept: this only asks to change its memory type.",
  "approval.file":
    "Already kept: this asks to keep it in the part you pick, too.",
  "approval.rejectArchive": "It stays on the Board as it is.",
  "approval.rejectGoal": "The goal will be cancelled.",
  "approval.rejectKeeper": "The Keeper stays as it is.",
  "approval.rejectKept": "It stays where it is, still kept.",
  "approval.rejectNote": "The note will be rejected; agents stop seeing it.",
  "approval.undoReject": "Undo reject",
  "approval.askedBy": "Asked by {who}",
  "approval.expiresIn": {
    one: "expires in 1 min",
    other: "expires in {count} min",
  },
  "approval.archiveNote":
    "These goals are done and filed in Long-term memory. A yes takes each ticked goal off the Board; Unarchive brings it back.",
  "approval.elsewhere":
    "You already decided this on the board, so there is nothing left to approve here.",
  "approval.selectAll": "Select all",
  "approval.rejectAll": "Reject all",
  "approval.leftAs": {
    one: "1 left as it is",
    other: "{count} left as they are",
  },
  "notify.title": "Tell me when an agent asks",
  "notify.on": "Turn on",
  "notify.off": "Turn off",
  "notify.onHint":
    "On for this browser. Alerts say only that something is waiting; on a computer you can approve from the alert.",
  "notify.offHint":
    "Get an alert on this device when an agent asks for your approval. It never shows what the item says.",
  "notify.blocked":
    "This browser blocks notifications from sky-brain. Allow them in the site settings, then reload.",
  "notify.ios":
    "On iPhone and iPad: tap Share, then Add to Home Screen, and open sky-brain from there to turn alerts on.",
  "notify.unsupported":
    "This browser cannot get alerts. Try Chrome, Edge, Firefox or Safari.",
} as const satisfies MessageCatalog;
