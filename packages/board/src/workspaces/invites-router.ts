// Owner-managed workspace invitations. Check order matches the other board routes.
import express, { type Router } from "express";
import { randomUUID } from "node:crypto";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { boardWriteLimit } from "@sky-brain/kernel/http/request-checks";
import { validate } from "@sky-brain/kernel/http/validate";
import {
  InviteCreateRequestSchema,
  InviteListQuerySchema,
  WorkspaceTeamQuerySchema,
} from "@sky-brain/shared/invites";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  acceptReceivedInvite,
  createInvite,
  listInvites,
  listReceivedInvites,
  listWorkspaceMembers,
  pendingInviteForOwner,
  recordInviteEmailSent,
  revokeInvite,
} from "./invites-use-cases.ts";

interface InviteMail {
  to: string;
  workspaceName: string;
  role: "editor" | "viewer";
  identityNames?: string[] | null;
  signInUrl: string;
  idempotencyKey: string;
}

type SendInviteEmail = (message: InviteMail) => Promise<void>;

export function invitesRouter(options: {
  db: Db;
  limiter: RateLimiter;
  now: () => Date;
  publicUrl?: string;
  sendInviteEmail?: SendInviteEmail;
}): Router {
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);
  router.get("/", async (req, res) => {
    const query = validate(InviteListQuerySchema, req.query);
    res
      .status(200)
      .json(
        await listInvites(options.db, callContextOf(req), query.workspace_id),
      );
  });
  router.post("/", limit, async (req, res) => {
    const body = validate(InviteCreateRequestSchema, req.body);
    const ctx = callContextOf(req);
    const created = await createInvite(options.db, ctx, body, options.now());
    let invite = created.invite;
    let email_sent = false;
    if (options.sendInviteEmail && options.publicUrl) {
      try {
        await options.sendInviteEmail({
          to: invite.email,
          workspaceName: created.workspaceName,
          role: invite.role,
          identityNames: created.identityNames,
          signInUrl: new URL("/sign-in", options.publicUrl).toString(),
          idempotencyKey: randomUUID(),
        });
        invite = (
          await recordInviteEmailSent(options.db, ctx, invite.id, options.now())
        ).invite;
        email_sent = true;
      } catch {
        // Do not expose provider errors or recipient details in logs or API responses.
        console.error("workspace invite email delivery failed");
      }
    }
    res.status(201).json({ invite, email_sent });
  });
  router.post("/:id/send-email", limit, async (req, res) => {
    if (!options.sendInviteEmail || !options.publicUrl) {
      throw new HttpError(
        503,
        "email_not_configured",
        "Invitation email is not configured on this server.",
      );
    }
    const ctx = callContextOf(req);
    const found = await pendingInviteForOwner(options.db, ctx, req.params.id);
    try {
      await options.sendInviteEmail({
        to: found.row.email,
        workspaceName: found.workspaceName,
        role: found.row.role as "editor" | "viewer",
        identityNames: found.identityNames,
        signInUrl: new URL("/sign-in", options.publicUrl).toString(),
        idempotencyKey: randomUUID(),
      });
    } catch {
      console.error("workspace invite email delivery failed");
      throw new HttpError(
        502,
        "email_delivery_failed",
        "The invitation email could not be sent. You can try again.",
      );
    }
    const result = await recordInviteEmailSent(
      options.db,
      ctx,
      req.params.id,
      options.now(),
    );
    res.status(200).json({ ...result, email_sent: true });
  });
  router.post("/:id/revoke", limit, async (req, res) => {
    res
      .status(200)
      .json(
        await revokeInvite(
          options.db,
          callContextOf(req),
          req.params.id,
          options.now(),
        ),
      );
  });
  return router;
}

export function receivedInvitesRouter(options: {
  db: Db;
  limiter: RateLimiter;
  now: () => Date;
}): Router {
  const router = express.Router();
  router.get("/", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.json(await listReceivedInvites(options.db, callContextOf(req)));
  });
  router.post(
    "/:id/accept",
    boardWriteLimit(options.limiter),
    async (req, res) => {
      res.json(
        await acceptReceivedInvite(
          options.db,
          callContextOf(req),
          req.params.id,
          options.now(),
        ),
      );
    },
  );
  return router;
}

export function workspaceMembersRouter(db: Db): Router {
  const router = express.Router();
  router.get("/", async (req, res) => {
    const { workspace_id } = validate(WorkspaceTeamQuerySchema, req.query);
    res.set("Cache-Control", "private, no-store");
    res.json(await listWorkspaceMembers(db, callContextOf(req), workspace_id));
  });
  return router;
}
