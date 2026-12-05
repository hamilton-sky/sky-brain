// The frame around every page: the side panel, its brain layers and the top bar.
import type { MessageCatalog } from "panel-frame-ui";

export const shell = {
  "nav.board": "Board",
  "nav.approvals": "Approvals",
  "nav.agents": "Agents",
  "nav.keepers": "Keepers",
  "nav.book": "Book",
  "nav.about": "About your brain",
  "nav.settings": "Settings",
  "nav.team": "Team",
  "shell.openBrain": "Open your brain",
  "shell.signOut": "Sign out",
  "shell.document": "Document",
  "shell.railOpen": "Open the side panel",
  "shell.railFold": "Fold the side panel",
  "layers.label": "Layers of your brain",
  "layers.show": "Show the layers",
  "layers.hide": "Hide the layers",
  "part.core": "Self-memory",
  "part.work": "Board",
  "part.short": "Inbox",
  "part.long": "Long-term memory",
} as const satisfies MessageCatalog;
