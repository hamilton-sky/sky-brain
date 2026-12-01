// Words many pages share: buttons, and the errors the server answers with, by code.
import type { MessageCatalog } from "panel-frame-ui";

export const common = {
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.create": "Create",
  "common.rename": "Rename",
  "common.close": "Close",
  "common.name": "Name",
  "common.all": "All",
  "common.you": "You",
  "common.quickAdd": "Quick add",
  "common.loading": "Loading",
  "error.not_found": "Not found, or not yours.",
  "error.rate_limited": "Too many requests. Wait a moment, then try again.",
  "error.too_large": "That is too long.",
  "error.secret_detected":
    "That looks like a secret (a key or a password), so it was not saved.",
  "error.humans_only": "Only a person can do this.",
  "error.role_cannot_write": "You can only view this workspace.",
  "error.unauthenticated": "You are signed out. Sign in again.",
  "error.invalid_state": "This changed in the meantime. Reload to see it.",
  "error.invalid_request": "Something in the request is not right.",
  "error.internal": "Something went wrong on the server.",
  "error.network": "Could not reach sky-brain. Check the connection.",
  "error.push_off": "Notifications are not set up yet.",
  "error.goal_cancelled": "The goal was cancelled.",
} as const satisfies MessageCatalog;
