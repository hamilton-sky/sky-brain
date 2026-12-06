// Everyday actions an agent does for its person (D45): create and rename a project, and comment
// on an entry. Each calls the use case the REST route calls (core.ts), so the agent gets
// exactly the person's checks (owner or editor; another workspace is 404). Approving, rejecting,
// releasing, deleting, rules, Self-memory and sharing stay with people (CLAUDE.md hard rule 3).
import type { McpServer } from "@modelcontextprotocol/server";
import { CommentCreateRequestSchema } from "@sky-brain/shared/comments";
import { HeartbeatRequestSchema } from "@sky-brain/shared/keepers";
import {
  ProjectCreateRequestSchema,
  ProjectRenameRequestSchema,
} from "@sky-brain/shared/projects";
import { IdSchema } from "@sky-brain/shared/scope";
import { z } from "zod";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { validate } from "@sky-brain/kernel/http/validate";
import { heartbeat } from "@sky-brain/board/keepers/keepers-use-cases";
import {
  createProject,
  renameProject,
} from "@sky-brain/board/projects/projects-use-cases";
import type { Core, Run } from "./core.ts";
import { toToolResult, WRITE } from "./tool-result.ts";
import { identityArgs, identityOf, type CallFor } from "./hat-lens.ts";

const name = ProjectRenameRequestSchema.shape.name;

const W = { write: true } as const;

/** Projects and comments go through the identity lens (D44, D64, D80). */
export function registerEverydayTools(
  server: McpServer,
  core: Core,
  run: Run,
  runFor: CallFor,
): void {
  const { db, now } = core;
  server.registerTool(
    "create_project",
    {
      title: "Create a project",
      description:
        "Creates a project in one of the person's workspaces, where they are an owner or " +
        "editor. The slug comes from the name. Returns the project with its id. Under an " +
        "identity, the project belongs to it (D80).",
      inputSchema: z.object({ workspace_id: IdSchema, name, ...identityArgs }),
      annotations: WRITE,
    },
    async ({ identity, hat, ...args }) =>
      toToolResult(
        await (
          await runFor(identityOf({ identity, hat }))
        )(
          (ctx) =>
            createProject(db, ctx, validate(ProjectCreateRequestSchema, args)),
          W,
        ),
      ),
  );

  server.registerTool(
    "rename_project",
    {
      title: "Rename a project",
      description:
        "Changes a project's display name. The slug and everything in the project stay.",
      inputSchema: z.object({ project_id: IdSchema, name, ...identityArgs }),
      annotations: WRITE,
    },
    async ({ project_id, identity, hat, ...body }) =>
      toToolResult(
        await (
          await runFor(identityOf({ identity, hat }))
        )(
          (ctx) =>
            renameProject(
              db,
              ctx,
              project_id,
              validate(ProjectRenameRequestSchema, body),
            ),
          W,
        ),
      ),
  );

  server.registerTool(
    "comment",
    {
      title: "Comment on an entry",
      description:
        "Adds a comment to an entry (a document, note or Inbox item), marked as yours. " +
        "quote is the passage it is about; leave it out for a general note. Only the " +
        "person resolves or deletes comments.",
      inputSchema: z.object({
        entry_id: IdSchema,
        ...CommentCreateRequestSchema.shape,
        ...identityArgs,
      }),
      annotations: WRITE,
    },
    async ({ entry_id, identity, hat, ...body }) =>
      toToolResult(
        await (
          await runFor(identity ?? hat)
        )(
          (ctx) =>
            core.entries.comment(
              ctx,
              entry_id,
              parseRequest(CommentCreateRequestSchema, body),
              now(),
            ),
          W,
        ),
      ),
  );

  server.registerTool(
    "keeper_heartbeat",
    {
      title: "Keeper heartbeat",
      description:
        "The check-in of the person's heartbeat routine (D65). Queues the Keeper jobs " +
        "whose schedule is due, in each Keeper's mode, and returns the jobs ready to claim " +
        "(ready, with the Keepers project id) and how many wait for the person's Approve. " +
        "workspace_id defaults to the brain chosen for this connection.",
      inputSchema: HeartbeatRequestSchema,
      annotations: WRITE,
    },
    async (args) =>
      toToolResult(
        await run((ctx) => {
          const body = parseRequest(HeartbeatRequestSchema, args);
          return heartbeat(db, ctx, body.workspace_id, now(), core.events);
        }, W),
      ),
  );
}
