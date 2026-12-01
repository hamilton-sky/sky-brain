// Check order step 3: agents get 403 `humans_only` before any lookup, whatever the id. The use
// case asks the policy again, so an MCP tool that calls it directly is refused the same way.
import type { RequestHandler } from "express";
import { personFor, type PersonOnlyAction } from "../policy/policy.ts";
import { actorOf } from "./middleware.ts";

export const requirePerson =
  (action: PersonOnlyAction): RequestHandler =>
  (req, _res, next) => {
    personFor(actorOf(req), action);
    next();
  };
