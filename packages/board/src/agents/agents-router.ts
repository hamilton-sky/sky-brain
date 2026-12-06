// `/api/v1/agents` (D25 part 1): a person lists, creates and deletes their agent profiles and
// binds each connected app to one; and under `/hats` (D44), the hats of the brain they own and
// which hat each app works under. People only (hard rule 3): an agent never picks its own role
// or hat.
import {
  AgentBindRequestSchema,
  AppDisconnectRequestSchema,
  AgentProfileCreateRequestSchema,
  AgentProfileUpdateRequestSchema,
} from "@sky-brain/shared/agents";
import { templateOf } from "@sky-brain/shared/agent-templates";
import {
  HatBindRequestSchema,
  HatCreateRequestSchema,
} from "@sky-brain/shared/hats";
import { IdSchema } from "@sky-brain/shared/scope";
import express, { type Router } from "express";
import { personOf } from "@sky-brain/kernel/actor/keys";
import { actorOf } from "@sky-brain/kernel/actor/middleware";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import type { Db } from "@sky-brain/db/client";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { validate } from "@sky-brain/kernel/http/validate";
import { ownWorkspace } from "@sky-brain/memory/memories";
import { disconnectApp } from "./connected-apps.ts";
import { bindHat, createHat, deleteHat, listAccessibleHats } from "./hats.ts";
import { ownedHat, profileActivity, setProfileHat } from "./agent-roster.ts";
import {
  createProfile,
  deleteProfile,
  listConnectedApps,
  setAppRoles,
  listProfiles,
} from "./profiles.ts";

export function agentsRouter(options: { db: Db }): Router {
  const { db } = options;
  const router = express.Router();
  router.use(requirePerson("agents"));

  router.get("/", async (req, res) => {
    const person = personOf(actorOf(req));
    res.status(200).json({
      profiles: await listProfiles(db, person),
      apps: await listConnectedApps(db, person),
    });
  });

  router.post("/profiles", async (req, res) => {
    const body = validate(AgentProfileCreateRequestSchema, req.body);
    const person = personOf(actorOf(req));
    // A template brings its kind (D57): a Keeper stays a Keeper.
    if (body.template !== undefined) {
      const template = templateOf(body.template);
      if (!template) {
        throw new HttpError(400, "invalid_request", "No such template.", {
          field: "template",
        });
      }
      body.kind = template.kind;
    }
    if (body.hat_id !== undefined) {
      if (body.kind === "steward") {
        throw new HttpError(
          400,
          "keeper_no_hat",
          "A Keeper works under every identity; only a Worker has one.",
          { field: "hat_id" },
        );
      }
      if (!(await ownedHat(db, person, body.hat_id))) {
        throw new HttpError(404, "not_found", "No such identity.");
      }
    }
    const profile = await createProfile(db, person, body);
    if (!profile) {
      throw new HttpError(
        409,
        "slug_taken",
        "You already have a profile with that name.",
      );
    }
    res.status(201).json({ profile });
  });

  router.patch("/profiles/:id", async (req, res) => {
    const id = validate(IdSchema, req.params.id);
    const body = validate(AgentProfileUpdateRequestSchema, req.body);
    const result = await setProfileHat(
      db,
      personOf(actorOf(req)),
      id,
      body.hat_id,
    );
    if (result === "no_profile") {
      throw new HttpError(404, "not_found", "No such profile.");
    }
    if (result === "no_hat")
      throw new HttpError(404, "not_found", "No such identity.");
    if (result === "keeper") {
      throw new HttpError(
        400,
        "keeper_no_hat",
        "A Keeper works under every identity; only a Worker has one.",
        { field: "hat_id" },
      );
    }
    res.status(200).json({ id, hat_id: body.hat_id });
  });

  router.get("/profiles/:id/activity", async (req, res) => {
    const id = validate(IdSchema, req.params.id);
    const activity = await profileActivity(db, personOf(actorOf(req)), id);
    if (!activity) throw new HttpError(404, "not_found", "No such profile.");
    res.status(200).json({ activity });
  });

  router.delete("/profiles/:id", async (req, res) => {
    const id = validate(IdSchema, req.params.id);
    if (!(await deleteProfile(db, personOf(actorOf(req)), id))) {
      throw new HttpError(404, "not_found", "No such profile.");
    }
    res.status(204).end();
  });

  router.post("/disconnect", async (req, res) => {
    const { client_id } = validate(AppDisconnectRequestSchema, req.body);
    if (!(await disconnectApp(db, personOf(actorOf(req)), client_id))) {
      throw new HttpError(404, "not_found", "You have not connected that app.");
    }
    res.status(204).end();
  });

  router.post("/bind", async (req, res) => {
    const body = validate(AgentBindRequestSchema, req.body);
    const ids = body.profile_ids ?? (body.profile_id ? [body.profile_id] : []);
    const result = await setAppRoles(
      db,
      personOf(actorOf(req)),
      body.client_id,
      ids,
    );
    if (result === "no_app") {
      throw new HttpError(404, "not_found", "You have not connected that app.");
    }
    if (result === "no_profile") {
      throw new HttpError(404, "not_found", "No such profile.");
    }
    res
      .status(200)
      .json({ client_id: body.client_id, profile_ids: [...new Set(ids)] });
  });

  router.get("/hats", async (req, res) => {
    const workspaceId =
      typeof req.query.workspace_id === "string"
        ? req.query.workspace_id
        : undefined;
    res
      .status(200)
      .json({ hats: await listAccessibleHats(db, actorOf(req), workspaceId) });
  });

  router.post("/hats", async (req, res) => {
    const body = validate(HatCreateRequestSchema, req.body);
    const ws = await ownWorkspace(db, actorOf(req));
    const hat = await createHat(db, ws, body);
    if (!hat) {
      throw new HttpError(
        409,
        "slug_taken",
        "You already have an identity with that name.",
      );
    }
    res.status(201).json({ hat });
  });

  router.delete("/hats/:id", async (req, res) => {
    const id = validate(IdSchema, req.params.id);
    const ws = await ownWorkspace(db, actorOf(req));
    const result = await deleteHat(db, ws, id);
    if (result === "not_found")
      throw new HttpError(404, "not_found", "No such identity.");
    if (result === "in_use") {
      throw new HttpError(
        409,
        "hat_in_use",
        "Some memories or projects still belong to this identity. Move them back to shared first.",
      );
    }
    res.status(204).end();
  });

  router.post("/hats/bind", async (req, res) => {
    const body = validate(HatBindRequestSchema, req.body);
    const actor = actorOf(req);
    const ws = await ownWorkspace(db, actor);
    const result = await bindHat(
      db,
      personOf(actor),
      ws,
      body.client_id,
      body.hat_id,
    );
    if (result === "no_app") {
      throw new HttpError(404, "not_found", "You have not connected that app.");
    }
    if (result === "no_hat")
      throw new HttpError(404, "not_found", "No such identity.");
    res.status(200).json({ client_id: body.client_id, hat_id: body.hat_id });
  });

  return router;
}
