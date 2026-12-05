// Test harness (spec.md Interfaces -> How a test reaches the server). Seeds insert rows
// directly, bypassing the trust rules and guards: tests only.
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import type { Push } from "@sky-brain/approvals/push/push";
import type { Actor } from "@sky-brain/shared/actor";
import { randomBytes } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ActorResolver } from "@sky-brain/kernel/actor/middleware";
import { createApp } from "../app.ts";
import type { Db } from "@sky-brain/db/client";
import type { InviteEmailSender } from "../email/invite-email.ts";

export type { Db };

// createTestDb lives in packages/db; re-exported so existing tests and bench/ keep working.
export { closeTestDb, createTestDb } from "@sky-brain/db/test-db";

// The row seeds live in their packages, so package tests use them too.
export { seedFeature, seedProject } from "@sky-brain/db/test-seeds";
export { seedEntry, seedWorkspace } from "@sky-brain/memory/test-seeds";

export interface TestResponse {
  status: number;
  headers: Headers;
  /** The parsed JSON body, or null when the body is not JSON. */
  body: any;
  text: string;
}

export interface TestClient {
  get(path: string): Promise<TestResponse>;
  post(path: string, body?: unknown): Promise<TestResponse>;
  patch(path: string, body?: unknown): Promise<TestResponse>;
  delete(path: string, body?: unknown): Promise<TestResponse>;
  request(path: string, init?: RequestInit): Promise<TestResponse>;
}

export interface TestServer {
  /** http://127.0.0.1:<port> */
  url: string;
  /** Every request carries that actor. */
  as(actor: Actor): TestClient;
  /** Requests carry no actor. */
  anonymous: TestClient;
  close(): Promise<void>;
}

export interface TestServerOptions {
  db: Db;
  now?: () => Date;
  /** Default false. */
  devActorHeader?: boolean;
  webDist?: string;
  /** Web push for approval requests. Default: off. */
  push?: Push;
  /** Hybrid search's embedder and background runner (D47). Default: words only. */
  semantic?: Semantic;
  /** A fake email sender for invitation delivery tests. */
  sendInviteEmail?: InviteEmailSender;
  publicUrl?: string;
}

export async function toTestResponse(res: Response): Promise<TestResponse> {
  const text = await res.text();
  let body: any;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, headers: res.headers, body, text };
}

export function testClient(url: string, token: string | undefined): TestClient {
  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (token) headers.set("authorization", `Bearer ${token}`);
    return toTestResponse(await fetch(url + path, { ...init, headers }));
  };
  const withBody = (method: string) => (path: string, body?: unknown) =>
    request(
      path,
      body === undefined
        ? { method }
        : {
            method,
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          },
    );
  return {
    get: (path) => request(path),
    post: withBody("POST"),
    patch: withBody("PATCH"),
    delete: withBody("DELETE"),
    request,
  };
}

/**
 * The app on a free 127.0.0.1 port. `as(actor)` sends an opaque `Authorization: Bearer <random>`
 * that this harness's resolver maps back to the actor, the header real tokens will use.
 */
export async function startTestServer(
  opts: TestServerOptions,
): Promise<TestServer> {
  const actors = new Map<string, Actor>();
  const tokens = new Map<string, string>();
  const resolveActor: ActorResolver = (req) => {
    const match = /^Bearer (\S+)$/.exec(req.get("authorization") ?? "");
    return match ? actors.get(match[1]!) : undefined;
  };
  const app = createApp({
    db: opts.db,
    resolveActor,
    devActorHeader: opts.devActorHeader ?? false,
    ...(opts.now ? { now: opts.now } : {}),
    ...(opts.webDist ? { webDist: opts.webDist } : {}),
    ...(opts.push ? { push: opts.push } : {}),
    ...(opts.semantic ? { semantic: opts.semantic } : {}),
    ...(opts.sendInviteEmail ? { sendInviteEmail: opts.sendInviteEmail } : {}),
    ...(opts.publicUrl ? { publicBaseUrl: opts.publicUrl } : {}),
  });
  const server = await new Promise<Server>((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", (err?: Error) =>
      err ? reject(err) : resolve(s),
    );
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    as(actor) {
      const key = JSON.stringify(actor);
      let token = tokens.get(key);
      if (!token) {
        token = randomBytes(16).toString("hex");
        tokens.set(key, token);
        actors.set(token, actor);
      }
      return testClient(url, token);
    },
    anonymous: testClient(url, undefined),
    close: () => closeServer(server),
  };
}

/** Stops a test HTTP server, dropping keep-alive connections. */
export function closeServer(server: Server): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
    server.closeAllConnections();
  });
}
