import { memberRole } from "@sky-brain/kernel/scope/member-role";
import { withWorkspace } from "@sky-brain/kernel/scope/selected-workspace";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { z } from "zod";
import express from "express";
import { fileURLToPath } from "node:url";
import {
  actorMiddleware,
  actorOf,
  type ActorResolver,
} from "@sky-brain/kernel/actor/middleware";
import type { Auth } from "./auth/auth.ts";
import { mountAuth } from "./auth/routes.ts";
import { mountPublicPages } from "./public-pages/routes.ts";
import { sessionActorResolver } from "./auth/session-resolver.ts";
import type { Db } from "@sky-brain/db/client";
import { deviceFlowRouter } from "@sky-brain/board/devices/device-flow";
import { devicesRouter } from "@sky-brain/board/devices/devices-router";
import { createRateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { errorHandler } from "@sky-brain/kernel/http/error-handler";
import { requireJsonWrites } from "@sky-brain/kernel/http/json-writes";
import { mountMcp } from "./mcp/route.ts";
import { mcpCore } from "./mcp/core.ts";
import { bookRouter } from "./book/book-router.ts";
import { entriesRouter, memoriesRouter } from "@sky-brain/memory/memory-router";
import type { Semantic } from "@sky-brain/memory/embed/semantic";
import { agentsRouter } from "@sky-brain/board/agents/agents-router";
import { approvalsRouter } from "@sky-brain/approvals/approvals/approvals-router";
import { noPush, type Push } from "@sky-brain/approvals/push/push";
import { pushRouter } from "@sky-brain/approvals/push/push-router";
import { meRouter } from "./agents/me-router.ts";
import { projectsRouter } from "@sky-brain/board/projects/projects-router";
import { mintRouter } from "@sky-brain/kernel/run-tokens/mint-router";
import { runTokenResolver } from "@sky-brain/kernel/run-tokens/resolver";
import { verbMiddleware } from "@sky-brain/kernel/run-tokens/verbs";
import { goalsRouter } from "@sky-brain/board/tasks/goals-router";
import { tasksRouter } from "@sky-brain/board/tasks/tasks-router";
import { subscribeKeepers } from "@sky-brain/board/keepers/keeper-events";
import { keepersRouter } from "@sky-brain/board/keepers/keepers-router";
import { DomainEvents } from "@sky-brain/kernel/events/domain-events";
import {
  invitesRouter,
  receivedInvitesRouter,
  workspaceMembersRouter,
} from "@sky-brain/board/workspaces/invites-router";
import type { InviteEmailSender } from "./email/invite-email.ts";

export interface AppOptions {
  db: Db;
  /** Finds the actor of a request. Default: the session cookie when `auth` is given, else none. */
  resolveActor?: ActorResolver;
  /** Honour `X-Dev-Actor`. Default false; see `devActorHeaderEnabled`. */
  devActorHeader?: boolean;
  /**
   * How many proxies in front of the app to trust for the client address and scheme
   * (X-Forwarded-For / X-Forwarded-Proto / X-Forwarded-Host). Default: 1 (the one Render
   * proxy hop assumed in ticket 01's Answer), or 0 when `devActorHeader` is on: `pnpm dev`
   * listens on 127.0.0.1 with no proxy, and a trusted X-Forwarded-Host would let a rebinding
   * page pass the dev actor's localhost check (D15). Must be 0 while `devActorHeader` is on.
   */
  trustProxyHops?: number;
  /**
   * The public origin people reach the app at, such as `https://brain.example`. When set,
   * `verification_uri` is built from it instead of the request's Host.
   */
  publicBaseUrl?: string;
  /** The clock routes use. Default: `() => new Date()`. */
  now?: () => Date;
  /** Folder holding the web build. Default: apps/web/dist. */
  webDist?: string;
  /** Better Auth and the origin it serves (`authFromConfig`). Default: no auth routes. */
  auth?: { instance: Auth; publicUrl: string };
  /** Web push for approval requests (`pushFromEnv`). Default: off. */
  push?: Push;
  /** Hybrid search (D47): the embedder (`embedderFromEnv`) and the after-response runner. Default: words only. */
  semantic?: Semantic;
  /** Resend-backed workspace invitation sender; optional for local and unconfigured deployments. */
  sendInviteEmail?: InviteEmailSender;
}

const defaultWebDist = fileURLToPath(
  new URL("../../web/dist", import.meta.url),
);

function trustProxyHopsOf(options: AppOptions): number {
  const devActorHeader = options.devActorHeader ?? false;
  const hops = options.trustProxyHops ?? (devActorHeader ? 0 : 1);
  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error(
      `createApp: trustProxyHops must be a whole number of at least 0, got ${hops}`,
    );
  }
  if (devActorHeader && hops > 0) {
    throw new Error(
      "createApp: trustProxyHops must be 0 while devActorHeader is on (D15)",
    );
  }
  return hops;
}

/** The origin of `raw` without a trailing slash; throws unless it is a bare http(s) origin. */
function publicBaseUrlOf(raw: string): string {
  let url: URL | undefined;
  try {
    url = new URL(raw);
  } catch {
    url = undefined;
  }
  if (
    !url ||
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    throw new Error(
      `createApp: publicBaseUrl must be a bare http(s) origin such as https://brain.example, got "${raw}"`,
    );
  }
  return url.origin;
}

export function createApp(options: AppOptions): express.Express {
  const webDist = options.webDist ?? defaultWebDist;
  const db = options.db;
  // Every time comparison in a route uses this clock, so tests can move time.
  const now = options.now ?? (() => new Date());
  const hops = trustProxyHopsOf(options);
  const rawPublicBaseUrl = options.publicBaseUrl ?? options.auth?.publicUrl;
  const publicBaseUrl =
    rawPublicBaseUrl === undefined
      ? undefined
      : publicBaseUrlOf(rawPublicBaseUrl);
  const app = express();
  // Take the client address and scheme from the last `hops` entries the proxies in front add to
  // X-Forwarded-For / X-Forwarded-Proto, never from earlier, caller-sent ones. 0 trusts none.
  app.set("trust proxy", hops === 0 ? false : hops);

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // The privacy policy and docs, public, before the web catch-all that would shadow them (D81).
  // With no public URL set (tests, bare dev) they name the production origin.
  mountPublicPages(app, publicBaseUrl ?? "https://www.sky-ai-brain.com");

  // Check order step 5: one limiter for every board write, per actor and device, on the app
  // clock; the board's routers and the MCP board tools share it.
  const boardLimiter = createRateLimiter({ now: () => now().getTime() });
  const push = options.push ?? noPush;
  // Domain events: captures, kept entries and done tasks wake the Keepers
  // (D60), and a Keeper asking to run is pushed like an approval (D65). Board cannot import
  // approvals, so the push goes in here.
  const events = subscribeKeepers(new DomainEvents(), (tx, userId, message) =>
    push.notify(tx, userId, message),
  );

  // Before /api/v1, the /api 404, express.static and the catch-all, which would shadow it.
  if (options.auth) {
    mountAuth(app, options.auth.instance, db);
    mountMcp(app, {
      auth: options.auth.instance,
      db,
      now,
      limiter: boardLimiter,
      publicUrl: options.auth.publicUrl,
      push,
      events,
      ...(options.semantic ? { semantic: options.semantic } : {}),
    });
  }

  // The anonymous device flow: before the actor middleware, with its own body parser.
  app.use("/api/device", deviceFlowRouter({ db, now, publicBaseUrl }));

  // Check order step 1: a device or run token first (`sbd_`/`sbr_`), then the existing resolver
  // (the session cookie when `auth` is given).
  const runTokens = runTokenResolver(db, now);
  const otherActors: ActorResolver =
    options.resolveActor ??
    (options.auth
      ? sessionActorResolver(options.auth.instance)
      : () => undefined);
  const resolveActor: ActorResolver = async (req) =>
    (await runTokens(req)) ?? (await otherActors(req));

  // Check order steps 1 to 3: the actor before the body, so an anonymous body is never read;
  // then the verb check for device and run tokens, before any router.
  app.use(
    "/api/v1",
    actorMiddleware({
      resolveActor,
      devActorHeader: options.devActorHeader ?? false,
    }),
    requireJsonWrites(),
    express.json({ limit: "64kb" }),
    verbMiddleware(),
    async (req, _res, next) => {
      const workspace = req.get("x-sky-brain-workspace");
      if (workspace === undefined) return next();
      const actor = actorOf(req);
      if (
        actor.kind !== "human" ||
        !z.uuid().safeParse(workspace).success ||
        !(await memberRole(db, workspace, actor))
      ) {
        throw new HttpError(404, "not_found", "No such brain.");
      }
      withWorkspace(workspace, next);
    },
  );

  app.use("/api/v1/devices", devicesRouter({ db, now }));
  app.use("/api/v1/run-tokens", mintRouter({ db, now }));

  app.use("/api/v1/me", meRouter({ db, limiter: boardLimiter }));
  app.use(
    "/api/v1/me/invites",
    receivedInvitesRouter({ db, limiter: boardLimiter, now }),
  );
  app.use("/api/v1/members", workspaceMembersRouter(db));
  app.use("/api/v1/agents", agentsRouter({ db }));
  app.use("/api/v1/projects", projectsRouter({ db, limiter: boardLimiter }));
  app.use(
    "/api/v1/invites",
    invitesRouter({
      db,
      limiter: boardLimiter,
      now,
      ...(publicBaseUrl ? { publicUrl: publicBaseUrl } : {}),
      ...(options.sendInviteEmail
        ? { sendInviteEmail: options.sendInviteEmail }
        : {}),
    }),
  );
  app.use("/api/v1/goals", goalsRouter({ db, now, limiter: boardLimiter }));
  app.use(
    "/api/v1/keepers",
    keepersRouter({ db, now, limiter: boardLimiter, events }),
  );
  const semantic = options.semantic ? { semantic: options.semantic } : {};
  app.use(
    "/api/v1/tasks",
    tasksRouter({ db, now, limiter: boardLimiter, events, ...semantic }),
  );
  app.use(
    "/api/v1/memories",
    memoriesRouter({ db, now, limiter: boardLimiter }),
  );
  app.use(
    "/api/v1/entries",
    entriesRouter({
      db,
      now,
      limiter: boardLimiter,
      ...semantic,
      events,
    }),
  );
  app.use(
    "/api/v1/approvals",
    approvalsRouter({ db, now, limiter: boardLimiter, push, events }),
  );
  app.use("/api/v1/push", pushRouter({ db, push, limiter: boardLimiter }));
  app.use(
    "/api/v1/book",
    bookRouter(
      mcpCore({
        db,
        now,
        limiter: boardLimiter,
        push,
        semantic: options.semantic,
        events,
      }),
    ),
  );

  app.use("/api", (_req, res) => {
    res
      .status(404)
      .json({ error: { code: "not_found", message: "No such API route." } });
  });

  app.use(express.static(webDist));

  app.get("/{*splat}", (_req, res) => {
    res.sendFile("index.html", { root: webDist }, (err) => {
      if (err && !res.headersSent) {
        res.status(404).type("text/plain").send("Not found");
      }
    });
  });

  // Last, and for the API only: other paths keep Express's own error page.
  app.use("/api", errorHandler);

  return app;
}
