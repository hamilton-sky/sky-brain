// The actor layer over HTTP (spec.md Interfaces -> Check order steps 1 to 3).
import type { Actor } from "@sky-brain/shared/actor";
import express from "express";
import { request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { errorHandler } from "@sky-brain/kernel/http/error-handler";
import {
  closeTestDb,
  createTestDb,
  startTestServer,
  type Db,
  type TestServer,
} from "../testing/harness.ts";
import { actorKey, auditActor, personOf } from "@sky-brain/kernel/actor/keys";
import { actorMiddleware, actorOf } from "@sky-brain/kernel/actor/middleware";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";

const alice: Actor = { kind: "human", user_id: "alice" };
const builder: Actor = {
  kind: "agent",
  agent_id: "claude-code/builder",
  on_behalf_of: "alice",
};
const json = { "content-type": "application/json" };

let db: Db;
let off: TestServer;
let on: TestServer;

beforeAll(async () => {
  db = await createTestDb();
  off = await startTestServer({ db });
  on = await startTestServer({ db, devActorHeader: true });
}, 60_000);

afterAll(async () => {
  await off?.close();
  await on?.close();
  if (db) await closeTestDb(db);
}, 60_000);

describe("actor middleware", () => {
  it("refuses a request with no actor", async () => {
    for (const res of [
      await off.anonymous.get("/api/v1/entries"),
      await off.anonymous.post("/api/v1/entries", { title: "x" }),
      await on.anonymous.get("/api/v1/nothing-here"),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("unauthenticated");
    }
  });

  it("lets a known actor through, so an unknown path answers 404", async () => {
    const res = await off.as(alice).get("/api/v1/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("refuses an unknown bearer value", async () => {
    const res = await off.anonymous.request("/api/v1/nothing-here", {
      headers: { authorization: "Bearer not-a-token" },
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("unauthenticated");
  });

  it("refuses the dev header when it is off", async () => {
    for (const client of [off.anonymous, off.as(alice)]) {
      const res = await client.request("/api/v1/nothing-here", {
        headers: { "X-Dev-Actor": JSON.stringify(alice) },
      });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("dev_actor_disabled");
    }
  });

  it("refuses a malformed dev header", async () => {
    for (const bad of [
      "not json",
      "",
      JSON.stringify({ kind: "robot", user_id: "alice" }),
      JSON.stringify({ kind: "human" }),
      JSON.stringify({ kind: "human", user_id: "has space" }),
      JSON.stringify({ kind: "human", user_id: "x".repeat(65) }),
      JSON.stringify({ kind: "agent", agent_id: "claude-code/builder" }),
      JSON.stringify({ kind: "agent", agent_id: "Bad!", on_behalf_of: "a" }),
      JSON.stringify({ kind: "agent", agent_id: "-x", on_behalf_of: "a" }),
    ]) {
      const res = await on.anonymous.request("/api/v1/nothing-here", {
        headers: { "X-Dev-Actor": bad },
      });
      expect(res.status, bad).toBe(401);
      expect(res.body.error.code, bad).toBe("invalid_dev_actor");
    }
  });

  it("accepts the dev header in development", async () => {
    for (const actor of [alice, builder]) {
      const res = await on.anonymous.request("/api/v1/nothing-here", {
        headers: { "X-Dev-Actor": JSON.stringify(actor) },
      });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("not_found");
    }
  });

  it("refuses the dev header when the Host is not this machine", async () => {
    const port = new URL(on.url).port;
    const send = (host: string) =>
      new Promise<{ status: number; body: { error: { code: string } } }>(
        (resolve, reject) => {
          const req = httpRequest(
            `${on.url}/api/v1/nothing-here`,
            { headers: { Host: host, "X-Dev-Actor": JSON.stringify(alice) } },
            (res) => {
              let text = "";
              res.setEncoding("utf8");
              res.on("data", (chunk: string) => (text += chunk));
              res.on("end", () =>
                resolve({
                  status: res.statusCode ?? 0,
                  body: JSON.parse(text),
                }),
              );
            },
          );
          req.on("error", reject);
          req.end();
        },
      );
    for (const host of [`evil.example:${port}`, "evil.example"]) {
      const res = await send(host);
      expect(res.status, host).toBe(401);
      expect(res.body.error.code, host).toBe("dev_actor_disabled");
    }
    for (const host of [
      `127.0.0.1:${port}`,
      `localhost:${port}`,
      `[::1]:${port}`,
    ]) {
      const res = await send(host);
      expect(res.status, host).toBe(404);
      expect(res.body.error.code, host).toBe("not_found");
    }
  });

  it("checks the actor before the body", async () => {
    const malformed = await off.anonymous.request("/api/v1/entries", {
      method: "POST",
      headers: json,
      body: "{not json",
    });
    expect(malformed.status).toBe(401);
    expect(malformed.body.error.code).toBe("unauthenticated");

    const oversized = await off.anonymous.request("/api/v1/entries", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ body: "x".repeat(70 * 1024) }),
    });
    expect(oversized.status).toBe(401);
    expect(oversized.body.error.code).toBe("unauthenticated");
  });

  it("answers malformed JSON from an actor with 400 invalid_json", async () => {
    const res = await off.as(alice).request("/api/v1/entries", {
      method: "POST",
      headers: json,
      body: "{not json",
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_json");
  });

  it("answers a 70 KB body from an actor with 413 too_large", async () => {
    const res = await off.as(alice).request("/api/v1/entries", {
      method: "POST",
      headers: json,
      body: JSON.stringify({ body: "x".repeat(70 * 1024) }),
    });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("too_large");
    expect(res.body.error.field).toBeUndefined();
  });

  it("answers an unsupported or corrupt body encoding from an actor with 400", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const encoding of ["br2", "gzip"]) {
        const res = await off.as(alice).request("/api/v1/entries", {
          method: "POST",
          headers: { ...json, "content-encoding": encoding },
          body: JSON.stringify({ title: "x" }),
        });
        expect(res.status, encoding).toBe(400);
        expect(res.body.error.code, encoding).toBe("invalid_json");
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("keeps /healthz open without an actor", async () => {
    const res = await off.anonymous.get("/healthz");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe("requirePerson", () => {
  let server: Server;
  let url: string;
  let reached: Actor[] = [];

  beforeAll(async () => {
    const byToken: Record<string, Actor> = { human: alice, agent: builder };
    const app = express();
    app.use(
      actorMiddleware({
        resolveActor: (req) =>
          byToken[(req.get("authorization") ?? "").replace("Bearer ", "")],
        devActorHeader: false,
      }),
    );
    app.post("/only-people", requirePerson("approve"), (req, res) => {
      reached.push(actorOf(req));
      res.json({ ok: true });
    });
    app.use(errorHandler);
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const call = (token: string) =>
    fetch(`${url}/only-people`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });

  it("passes a human to the route", async () => {
    reached = [];
    const res = await call("human");
    expect(res.status).toBe(200);
    expect(reached).toEqual([alice]);
  });

  it("refuses an agent on a humans-only route", async () => {
    reached = [];
    const res = await call("agent");
    expect(res.status).toBe(403);
    const body: any = await res.json();
    expect(body.error.code).toBe("humans_only");
    expect(reached).toEqual([]);
  });
});

describe("actor keys", () => {
  it("gives the rate limiter key of each actor", () => {
    expect(actorKey(alice)).toBe("human:alice");
    expect(actorKey(builder)).toBe("agent:claude-code/builder:alice");
  });

  it("gives the audit actor of each actor", () => {
    expect(auditActor(alice)).toEqual({ actor: "human:alice", details: {} });
    expect(auditActor(builder)).toEqual({
      actor: "agent:claude-code/builder",
      details: { on_behalf_of: "alice" },
    });
  });

  it("names the person whose membership counts", () => {
    expect(personOf(alice)).toBe("alice");
    expect(personOf(builder)).toBe("alice");
  });
});
