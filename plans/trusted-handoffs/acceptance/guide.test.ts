import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Add a short first-use walkthrough to the existing connection guide.
// Use the existing capture, approval, claim, context and get operations.
it("the connection guide walks from Claude capture and human approval to retrieval in a fresh Codex session", () => {
  const guide = readFileSync(
    new URL("../../../docs/CONNECT.md", import.meta.url),
    "utf8",
  );
  expect(guide).toMatch(
    /Claude[\s\S]*?capture[\s\S]*?request_approval[\s\S]*?Codex[\s\S]*?claim_task/i,
  );
  expect(guide).toMatch(/\bcontext\b/i);
  expect(guide).toMatch(/\bget\b/i);
  expect(guide).toMatch(/\bsource\b|\brefs\b/i);
});
