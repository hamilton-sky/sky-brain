// What each task state is called on the Board (the goal dialog and the copied text).
import type { TaskStatus } from "../api.ts";

export const STEP_LABEL: Record<TaskStatus, string> = {
  pending: "to do",
  in_progress: "in progress",
  done: "done",
  failed: "failed",
  blocked: "blocked",
};
