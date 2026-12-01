// What each task state is called in the copied text, which goes into agents' prompts and so stays
// English (D78); the Board itself names states from the catalog (`status.<state>`).
import type { TaskStatus } from "../api.ts";

export const STEP_LABEL: Record<TaskStatus, string> = {
  pending: "to do",
  in_progress: "in progress",
  done: "done",
  failed: "failed",
  blocked: "blocked",
};
