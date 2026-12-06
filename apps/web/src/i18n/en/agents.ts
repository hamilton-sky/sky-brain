// Roles, identities and connected apps (D26, D30, D69, D75). Role templates show their name and
// job here; their instructions are what agents read, so they stay as the server wrote them.
import type { MessageCatalog } from "panel-frame-ui";

export const agents = {
  "roles.title": "Roles",
  "roles.new": "New role",
  "roles.about":
    "A role names what an agent does for you. Keepers look after the brain under every identity; Workers belong to an identity. Agents still only propose; you approve.",
  "roles.none": "No roles yet. Every app acts as a Guest.",
  "roles.shortId": "Short id",
  "roles.kind": "Kind",
  "roles.worker": "Worker",
  "roles.workerHint": "Does your work",
  "roles.keeper": "Keeper",
  "roles.keeperHint": "Looks after the brain, under every identity",
  "roles.workingNow": "working now",
  "roles.waiting": "{count} waiting for you",
  "roles.delete": "Delete",
  "roles.keeperNoIdentity": "No identity: sees every identity, only proposes.",
  "roles.identity": "Identity",
  "roles.noIdentity": "No identity",
  "roles.noIdentityHint": "Shows under every identity",
  "roles.underIdentity": "Appears under this identity",
  "roles.doingNow": "Doing now: {list}",
  "roles.instructions": "Instructions",
  "roles.skills": "Skills you approved for it:",
  "roles.skillsNote":
    "Made from approved procedural entries tagged for {name}. Only this agent gets them; the Coach proposes changes, you approve.",
  "role.secretary": "Secretary",
  "role.librarian": "Librarian",
  "role.coach": "Coach",
  "role.consolidator": "Consolidator",
  "role.builder": "Builder",
  "role.reviewer": "Reviewer",
  "role.po": "Product owner",
  "role.secretary.job":
    "Types and routes new Inbox items, one approval with Save to per item",
  "role.librarian.job":
    "Sorts long-term memory only: type, summary, links, duplicates, stale entries",
  "role.coach.job":
    "Debriefs finished goals and proposes better instructions for every agent",
  "role.consolidator.job":
    "Nightly: turns episodes into facts and habits, one Digest of at most 10 cards",
  "role.builder.job": "Does the tasks on the Board under its identity",
  "role.reviewer.job": "Checks the work under its identity",
  "role.po.job": "Plans goals and tasks under its identity",
  "identities.title": "Identities",
  "identities.new": "New identity",
  "identities.about":
    "You are one self with different identities, like parent, husband or engineer. An agent picks the identity that fits the chat, or asks you, and then sees only that side of you plus your shared self. An identity never lets an agent see more.",
  "identities.none": "No identities yet. Your agents see your whole brain.",
  "identities.aboutField": "What this side of you is about",
  "identity.family": "Family",
  "identity.family.about": "Home, the kids, family plans.",
  "identity.work": "Work",
  "identity.work.about": "The job, the team, projects.",
  "identity.friends": "Friends",
  "identity.friends.about": "Friends and plans with them.",
  "identity.health": "Health",
  "identity.health.about": "Health, sleep, sport.",
  "apps.title": "Connected apps",
  "apps.about":
    "Pick the roles each app may act as. With several, every write is signed by the role that did it, like Librarian · claude.ai. Pin an identity, or let the app pick the one that fits each chat.",
  "apps.none":
    "No app is connected yet. Add sky-brain as a connector in claude.ai or Claude Code first.",
  "apps.doubled":
    "An app listed twice connected twice. Each connection keeps its own roles and identity.",
  "apps.connection": "Connection …{id}",
  "apps.perChat": "Picks per chat",
  "apps.perChatHint": "The agent chooses the identity that fits, or asks",
  "apps.always": "Always {name}",
  "apps.alwaysHint": "Never sees your other identities",
  "apps.guest":
    "Guest: it may take any of your roles, and signs each write with the one it names.",
  "apps.alwaysRole": "Always {name}: every write is signed that way.",
  "apps.worksAs": "Works as {list}: each write is signed by the role doing it.",
  "apps.actsAs": "Acts as",
  "agents.search.roles": "Search roles",
  "agents.search.identities": "Search identities",
  "agents.search.apps": "Search connected apps",
  "agents.noMatches": "No matches.",
  "apps.disconnect": "Disconnect",
  "apps.disconnecting": "Disconnecting…",
  "apps.disconnectConnection": "Disconnect {name}, connection ending in {id}",
  "apps.disconnectTitle": "Disconnect {name}?",
  "apps.disconnectScope":
    "This connection will lose access to every brain in your account.",
  "apps.addRoleFirst": "Add a role in the Roles tab first.",
} as const satisfies MessageCatalog;
