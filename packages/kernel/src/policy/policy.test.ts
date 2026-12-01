// The policy alone: what only a person may do (hard rule 3), and who writes by role.
import type { Actor } from "@sky-brain/shared/actor";
import { describe, expect, it } from "vitest";
import { HttpError } from "../http/http-error.ts";
import {
  assertCanWrite,
  can,
  canWrite,
  PERSON_ONLY,
  personFor,
  trustOfWrite,
  type PersonOnlyAction,
} from "./policy.ts";

const person: Actor = { kind: "human", user_id: "ana" };
const agent: Actor = {
  kind: "agent",
  agent_id: "mcp/test",
  on_behalf_of: "ana",
};
const actions = Object.keys(PERSON_ONLY) as PersonOnlyAction[];

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    if (err instanceof HttpError) return `${err.status} ${err.code}`;
    throw err;
  }
  return undefined;
}

describe("person-only actions", () => {
  it.each(actions)("a person may %s", (action) => {
    expect(can(person, action)).toBe(true);
    expect(personFor(person, action)).toBe(person);
  });

  it.each(actions)("an agent may not %s: 403 humans_only", (action) => {
    expect(can(agent, action)).toBe(false);
    expect(codeOf(() => personFor(agent, action))).toBe("403 humans_only");
  });

  it("lists approve, reject and delete (hard rule 3)", () => {
    expect(actions).toEqual(
      expect.arrayContaining(["approve", "reject", "delete", "release_text"]),
    );
  });
});

describe("writing by role", () => {
  it("owners and editors write", () => {
    expect(canWrite("owner")).toBe(true);
    expect(canWrite("editor")).toBe(true);
    expect(codeOf(() => assertCanWrite("editor"))).toBeUndefined();
  });

  it("viewers and non-members do not: 403 role_cannot_write", () => {
    expect(canWrite("viewer")).toBe(false);
    expect(canWrite(undefined)).toBe(false);
    expect(codeOf(() => assertCanWrite("viewer"))).toBe(
      "403 role_cannot_write",
    );
    expect(codeOf(() => assertCanWrite(null))).toBe("403 role_cannot_write");
  });
});

describe("trust of a write", () => {
  it("an agent's write is proposed, a person's approved", () => {
    expect(trustOfWrite(agent)).toBe("proposed");
    expect(trustOfWrite(person)).toBe("approved");
  });
});
