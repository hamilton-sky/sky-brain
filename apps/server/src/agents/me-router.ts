// `/api/v1/me`: who the caller is and the workspaces they belong to, for the web page, and the
// person's own settings (D78). GET answers like the MCP `whoami` tool, plus the settings for a
// person; identity comes from the session or token only. Only the person changes their settings.
import express, { type Router } from "express";
import { PersonSettingsUpdateSchema } from "@sky-brain/shared/settings";
import { actorOf } from "@sky-brain/kernel/actor/middleware";
import { requirePerson } from "@sky-brain/kernel/actor/require-human";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { personFor } from "@sky-brain/kernel/policy/policy";
import {
  boardWriteLimit,
  parseRequest,
} from "@sky-brain/kernel/http/request-checks";
import { saveSettings, settingsOf } from "../settings/person-settings.ts";
import { whoami } from "../mcp/whoami.ts";

export function meRouter(options: { db: Db; limiter: RateLimiter }): Router {
  const { db } = options;
  const router = express.Router();
  router.get("/", async (req, res) => {
    const actor = actorOf(req);
    let me;
    try {
      me = await whoami(db, actor);
    } catch {
      throw new HttpError(404, "not_found", "No such user.");
    }
    const settings =
      actor.kind === "human"
        ? { settings: await settingsOf(db, actor.user_id) }
        : {};
    res.status(200).json({ kind: actor.kind, ...me, ...settings });
  });

  router.patch(
    "/settings",
    requirePerson("preferences"),
    boardWriteLimit(options.limiter),
    async (req, res) => {
      const change = parseRequest(PersonSettingsUpdateSchema, req.body);
      const person = personFor(actorOf(req), "preferences");
      res
        .status(200)
        .json({ settings: await saveSettings(db, person.user_id, change) });
    },
  );
  return router;
}
