// The pages' headers, the sign-in prompt, and the project picker on the Board.
import type { MessageCatalog } from "panel-frame-ui";

export const app = {
  "app.signInTitle": "Sign in to see your board",
  "app.signInBody":
    "Goals and tasks your agents propose wait here for your approval.",
  "app.signIn": "Sign in",
  "page.approval.title": "An agent is asking",
  "page.approval.description":
    "This is exactly what will change. Only you can approve it.",
  "page.approvals.description":
    "What your agents asked you to approve, in one place.",
  "page.keepers.description":
    "The Keepers look after your brain: when each one runs, whether it asks you first, and its jobs.",
  "page.board.description":
    "What your agents propose waits here. Only you approve. Review today's list, or see every goal.",
  "page.agents.title": "Roles and connected apps",
  "page.agents.description":
    "Name the roles your agents play, and pick the roles each app acts as.",
  "project.label": "Project",
  "project.rename": "Edit project",
  "project.new": "New project",
  "project.none": "No projects yet",
  "project.noneHint": "Create a project to start a board.",
  "project.workspace": "Workspace",
  "project.identity": "Identity",
  "project.allIdentities": "All identities",
  "project.noIdentity": "No identity (shared)",
  "project.noneForIdentity": "No projects for this identity yet",
  "project.keepersBoard": "Keepers board",
  "project.allProjects": "All projects",
} as const satisfies MessageCatalog;
