import { afterEach, describe, expect, it, vi } from "vitest";
import {
  api,
  request,
  setApiWorkspace,
  type BrainWorkspace,
  type Me,
} from "./api.ts";
import {
  initialBrain,
  personalBrain,
  rememberBrain,
  savedBrain,
} from "./brainSelection.ts";

const personal: BrainWorkspace = {
  id: "personal",
  name: "Mine",
  role: "owner",
  identity_ids: null,
};
const shared: BrainWorkspace = {
  id: "shared",
  name: "Studio",
  role: "editor",
  identity_ids: null,
};
const account: Me = {
  kind: "human",
  user_id: "alice",
  email: "alice@example.test",
  workspaces: [shared, personal],
};

afterEach(() => vi.unstubAllGlobals());

describe("active brain", () => {
  it("offers a choice for multiple brains or a pending invitation", () => {
    const personalOnly = { ...account, workspaces: [personal] };
    expect(personalBrain(account)).toBe(personal);
    expect(initialBrain(account, null, false)).toBeUndefined();
    expect(initialBrain(personalOnly, null, true)).toBeUndefined();
    expect(initialBrain(personalOnly, null, false)).toBe(personal);
    expect(
      initialBrain({ ...account, workspaces: [shared] }, null, false),
    ).toBeUndefined();
  });

  it("remembers the choice per account and validates that the brain is still accessible", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    rememberBrain("alice", shared.id);
    rememberBrain("bob", personal.id);

    expect(initialBrain(account, savedBrain("alice"), true)).toBe(shared);
    expect(savedBrain("bob")).toBe(personal.id);
    expect(savedBrain("charlie")).toBeNull();
    expect(
      initialBrain(
        { ...account, workspaces: [personal] },
        savedBrain("alice"),
        false,
      ),
    ).toBe(personal);
  });

  it("scopes content requests and leaves account and invitation requests unscoped", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(new Response("{}")),
    );
    vi.stubGlobal("fetch", fetch);

    setApiWorkspace(personal.id);
    await request("GET", "/api/v1/projects");
    await api.members(personal.id);
    setApiWorkspace(shared.id);
    await request("GET", "/api/v1/entries?layer=short");
    await request("POST", "/api/v1/goals", { project_id: "project" });
    await request("GET", "/api/v1/me");
    await request("POST", "/api/v1/me/invites/invitation/accept");

    const headers = fetch.mock.calls.map(
      ([, init]) => new Headers(init?.headers),
    );
    expect(headers.map((h) => h.get("x-sky-brain-workspace"))).toEqual([
      personal.id,
      personal.id,
      shared.id,
      shared.id,
      null,
      null,
    ]);
    expect(headers[3]?.get("content-type")).toBe("application/json");
  });
  it("sends the exact app connection id for an account-wide disconnect", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal("fetch", fetch);
    setApiWorkspace(shared.id);

    const id = "https://example.test/client?connection=abc123";
    await expect(api.disconnectApp(id)).resolves.toBeNull();
    const [path, init] = fetch.mock.calls[0]!;
    expect(path).toBe("/api/v1/agents/disconnect");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ client_id: id }));
    expect(new Headers(init?.headers).has("x-sky-brain-workspace")).toBe(false);
  });
});
