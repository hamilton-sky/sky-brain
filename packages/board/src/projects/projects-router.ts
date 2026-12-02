// `/api/v1/projects`: list, create and rename projects, and move one to an identity (D80) (projects-use-cases.ts holds the rules).
// Check order: actor (app); the board-write rate limit; request shape; then the use case.
import {
  ProjectCreateRequestSchema,
  ProjectIdentityRequestSchema,
  ProjectRenameRequestSchema,
  ProjectsListQuerySchema,
} from "@sky-brain/shared/projects";
import express, { type Router } from "express";
import { callContextOf } from "@sky-brain/kernel/actor/run-context";
import type { Db } from "@sky-brain/db/client";
import type { RateLimiter } from "@sky-brain/kernel/guards/ratelimit";
import { validate } from "@sky-brain/kernel/http/validate";
import { boardWriteLimit } from "@sky-brain/kernel/http/request-checks";
import {
  createProject,
  listProjects,
  renameProject,
} from "./projects-use-cases.ts";
import { setProjectIdentity } from "./project-identity.ts";

export function projectsRouter(options: {
  db: Db;
  limiter: RateLimiter;
}): Router {
  const { db } = options;
  const router = express.Router();
  const limit = boardWriteLimit(options.limiter);

  router.get("/", async (req, res) => {
    const query = validate(ProjectsListQuerySchema, req.query);
    res
      .status(200)
      .json(await listProjects(db, callContextOf(req), query.workspace_id));
  });

  router.post("/", limit, async (req, res) => {
    const body = validate(ProjectCreateRequestSchema, req.body);
    res.status(201).json(await createProject(db, callContextOf(req), body));
  });

  router.post("/:id/rename", limit, async (req, res) => {
    const id = req.params.id;
    const body = validate(ProjectRenameRequestSchema, req.body);
    res.status(200).json(await renameProject(db, callContextOf(req), id, body));
  });

  router.post("/:id/identity", limit, async (req, res) => {
    const id = req.params.id;
    const body = validate(ProjectIdentityRequestSchema, req.body);
    res
      .status(200)
      .json(await setProjectIdentity(db, callContextOf(req), id, body));
  });

  return router;
}
