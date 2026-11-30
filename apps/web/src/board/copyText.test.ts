import { describe, expect, it } from "vitest";
import type { Goal, Task } from "../api.ts";
import { goalText, taskText } from "./copyText.ts";

const task = (over: Partial<Task>): Task =>
  ({
    id: "t1",
    title: "A task",
    body: null,
    status: "pending",
    depends_on: [],
    files: null,
    ...over,
  }) as Task;

const tasks = [
  task({ id: "a", title: "Add the table", status: "done", body: "Migration." }),
  task({
    id: "b",
    title: "Bind an app",
    depends_on: ["a"],
    files: ["src/a.ts", "src/b.ts"],
    body: "Line one\n\nLine two",
  }),
];

describe("copy text", () => {
  it("copies one task with its state, body, order and files", () => {
    expect(taskText(tasks[1]!, 1, tasks)).toBe(
      "2. Bind an app (to do)\n   Line one\n\n   Line two\n   After #1.\n   Files: src/a.ts, src/b.ts",
    );
  });

  it("copies the goal with every task and how many are done", () => {
    const goal = { title: "Add lenses", body: "One brain." } as Goal;
    expect(goalText(goal, tasks)).toBe(
      [
        "# Add lenses",
        "",
        "One brain.",
        "",
        "## Tasks (1 of 2 done)",
        "",
        "1. Add the table (done)\n   Migration.",
        "",
        taskText(tasks[1]!, 1, tasks),
      ].join("\n"),
    );
  });

  it("copies a goal with no tasks as just its title and text", () => {
    expect(goalText({ title: "Empty", body: "" } as Goal, [])).toBe("# Empty");
  });
});
