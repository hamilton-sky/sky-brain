// ClientIdentityResolver (D50): a self-registered client is named by the one https host it
// returns to, or as a local client; anything sky-brain cannot vouch for gives no identity.
import { describe, expect, it } from "vitest";
import { dcrIdentity } from "./client-identity.ts";

const record = (redirectUris: string[], name: string | null = "Muse") => ({
  disabled: false,
  name,
  redirectUris,
});

describe("client identity", () => {
  it("client identity: one https host names the agent, the self-chosen name does not", () => {
    const id = dcrIdentity(
      "abc",
      record(
        ["https://Agent.Meta.AI/cb", "https://agent.meta.ai/other"],
        "Claude",
      ),
    );
    expect(id).toEqual({
      clientId: "abc",
      method: "dcr",
      host: "agent.meta.ai",
      agentId: "mcp/agent.meta.ai",
      displayName: "Claude",
    });
  });

  it("client identity: loopback-only redirects give a local agent id per client", () => {
    const a = dcrIdentity("one", record(["http://localhost:53682/cb"]));
    const b = dcrIdentity(
      "two",
      record(["http://127.0.0.1/cb", "http://[::1]:9/cb"]),
    );
    expect(a?.host).toBeNull();
    expect(a?.agentId).toMatch(/^mcp\/localhost\/[0-9a-f]{12}$/);
    expect(b?.agentId).toMatch(/^mcp\/localhost\/[0-9a-f]{12}$/);
    expect(a?.agentId).not.toBe(b?.agentId);
  });

  it("client identity: refused when sky-brain cannot vouch for a host", () => {
    for (const uris of [
      ["https://a.example/cb", "https://b.example/cb"],
      ["https://a.example/cb", "http://localhost/cb"],
      ["http://remote.example/cb"],
      ["myapp://callback"],
      ["https://localhost/cb"],
      ["not a url"],
      [],
    ]) {
      expect(dcrIdentity("x", record(uris))).toBeUndefined();
    }
    expect(dcrIdentity("x", undefined)).toBeUndefined();
    expect(
      dcrIdentity("x", { ...record(["https://a.example/cb"]), disabled: true }),
    ).toBeUndefined();
  });
});
