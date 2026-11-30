// The text the goal dialog's Copy buttons put on the clipboard: one task, or the goal with all its
// tasks, as Markdown a person can paste into a chat, a doc or another agent's prompt.
import type { Goal, Task } from "../api.ts";
import { STEP_LABEL } from "./stepLabel.ts";

/** One task: number, title, state, body, what it waits on, its files. */
export function taskText(task: Task, index: number, all: Task[]): string {
  const deps = task.depends_on
    .map((id) => all.findIndex((t) => t.id === id))
    .filter((i) => i >= 0)
    .map((i) => `#${i + 1}`);
  const lines = [`${index + 1}. ${task.title} (${STEP_LABEL[task.status]})`];
  if (task.body) lines.push(indent(task.body));
  if (deps.length > 0) lines.push(`   After ${deps.join(", ")}.`);
  if (task.files && task.files.length > 0)
    lines.push(`   Files: ${task.files.join(", ")}`);
  return lines.join("\n");
}

/** The goal's title and text, then every task in order. */
export function goalText(goal: Goal, tasks: Task[]): string {
  const head = [`# ${goal.title}`];
  if (goal.body) head.push("", goal.body);
  if (tasks.length === 0) return head.join("\n");
  const done = tasks.filter((t) => t.status === "done").length;
  return [
    ...head,
    "",
    `## Tasks (${done} of ${tasks.length} done)`,
    "",
    tasks.map((t, i) => taskText(t, i, tasks)).join("\n\n"),
  ].join("\n");
}

const indent = (text: string) =>
  text
    .split("\n")
    .map((l) => (l ? `   ${l}` : l))
    .join("\n");
