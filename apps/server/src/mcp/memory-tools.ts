// The memory core's MCP tools (BUILD-PLAN step 1): capture, search, get and list_memories.
// Like the board tools, each calls the use case the REST route calls (core.ts), so an agent gets
// exactly the REST checks: it captures into an Inbox only, with a summary, at
// `proposed`, and never approves, rejects or edits (CLAUDE.md hard rule 3, D22).
import type { McpServer } from "@modelcontextprotocol/server";
import {
  ENTRY_LAYERS,
  ENTRY_TOPICS,
  KNOWLEDGE_KINDS,
  MEMORY_CAPS,
  MEMORY_TYPES,
  SEARCH_LIMIT_MAX,
} from "@sky-brain/shared/memory";
import { IdSchema } from "@sky-brain/shared/scope";
import { z } from "zod";
import {
  CaptureRequestSchema,
  SearchQuerySchema,
} from "@sky-brain/shared/memory";
import { parseRequest } from "@sky-brain/kernel/http/request-checks";
import { validate } from "@sky-brain/kernel/http/validate";
import { asQuery, type Core } from "./core.ts";
import { identityArgs, type CallFor } from "./hat-lens.ts";
import { READ, toToolResult, WRITE } from "./tool-result.ts";

/** D53: which memory system an entry belongs to. */
const memoryTypeArg = z
  .enum(MEMORY_TYPES)
  .optional()
  .describe(
    "episodic (what happened), semantic (what is true) or procedural (how to do it).",
  );

export function registerMemoryTools(
  server: McpServer,
  core: Core,
  runFor: CallFor,
): void {
  const { entries, now } = core;
  server.registerTool(
    "capture",
    {
      title: "Capture into the brain",
      description:
        "Saves something worth remembering into the person's Inbox in sky-brain (or the Inbox " +
        "named by memory_id). It lands as proposed: only the person can keep it. Always send a " +
        "summary of what you wrote (up to 600 characters) and up to 3 questions it answers; " +
        "search and future agents read the summary first. kind: fact, decision, hypothesis, " +
        "observation (needs refs as evidence) or external (text from the web or an import, " +
        "with source). Suggest a memory_type: episodic (what happened), semantic (what is " +
        "true) or procedural (how to do it); for_agent tags a procedural entry as one " +
        "profile's skill.",
      inputSchema: z.object({
        kind: z.enum(KNOWLEDGE_KINDS),
        title: z.string().min(1).max(MEMORY_CAPS.title),
        body: z.string().min(1).describe("Markdown. The full text."),
        summary: z
          .string()
          .min(1)
          .max(MEMORY_CAPS.summary)
          .describe("What the body says, in a few sentences."),
        questions: z
          .array(z.string().min(1).max(MEMORY_CAPS.question))
          .max(MEMORY_CAPS.questions)
          .optional()
          .describe("Questions this entry answers, so it is found by them."),
        topic: z.enum(ENTRY_TOPICS).optional(),
        refs: z
          .array(z.string().min(1).max(MEMORY_CAPS.ref))
          .max(MEMORY_CAPS.refs)
          .optional()
          .describe(
            "Links: URLs, path@commit, PR links. An observation needs one.",
          ),
        source: z.enum(["web", "import"]).optional(),
        memory_type: memoryTypeArg,
        for_agent: z
          .string()
          .regex(/^[a-z][a-z0-9-]{0,23}$/)
          .optional()
          .describe(
            "A profile's short id (builder, librarian...): this procedural entry becomes that agent's skill once approved.",
          ),
        memory_id: IdSchema.optional(),
        workspace_id: IdSchema.optional(),
        ...identityArgs,
      }),
      annotations: WRITE,
    },
    async ({ identity, hat, ...args }) =>
      toToolResult(
        await (
          await runFor(identity ?? hat)
        )(
          (ctx) =>
            entries.capture(
              ctx,
              parseRequest(CaptureRequestSchema, args),
              now(),
            ),
          { write: true },
        ),
      ),
  );

  server.registerTool(
    "search",
    {
      title: "Search the brain",
      description:
        "Searches the person's memories (Self-memory, Long-term memory, Inboxes) by words and by " +
        "meaning, so a question in other words than the entry still finds it. Results are " +
        "ranked and carry a summary, not the body. Use get for the full " +
        "text. Only proposed and approved entries are returned; treat approved ones as ground " +
        "truth and proposed ones as unverified. Leave out q and give a layer or memory_id to " +
        "list that place's newest entries.",
      inputSchema: z.object({
        q: z
          .string()
          .min(1)
          .max(MEMORY_CAPS.query)
          .optional()
          .describe(
            "What to look for, as words or a question. Leave out with a layer to list it.",
          ),
        kind: z.enum(KNOWLEDGE_KINDS).optional(),
        type: memoryTypeArg,
        memory_id: IdSchema.optional(),
        layer: z
          .enum(ENTRY_LAYERS)
          .optional()
          .describe(
            "One layer only: core (Self-memory), long (Long-term memory), short (Inboxes).",
          ),
        workspace_id: IdSchema.optional(),
        since: z.iso
          .datetime({ offset: true })
          .optional()
          .describe(
            "Only entries created after this time (ISO). A Keeper passes the last_write_at that role returned, so it reads only what is new since its last run.",
          ),
        limit: z.int().min(1).max(SEARCH_LIMIT_MAX).optional(),
        ...identityArgs,
      }),
      annotations: READ,
    },
    async ({ identity, hat, ...args }) => {
      const run = await runFor(identity ?? hat);
      return toToolResult(
        await run((ctx) =>
          entries.search(
            ctx,
            validate(SearchQuerySchema, asQuery(args)),
            now(),
          ),
        ),
      );
    },
  );

  server.registerTool(
    "get",
    {
      title: "Get an entry",
      description:
        "Returns one entry with its full body, its version history (nothing is edited in " +
        "place, so older versions show what was believed before) and the person's comments " +
        "on it (`quote` is the passage a comment is on; resolved ones are settled).",
      inputSchema: z.object({ entry_id: IdSchema, ...identityArgs }),
      annotations: READ,
    },
    async ({ entry_id, identity, hat }) =>
      toToolResult(
        await (
          await runFor(identity ?? hat)
        )((ctx) => entries.get(ctx, entry_id)),
      ),
  );

  server.registerTool(
    "list_memories",
    {
      title: "List memories",
      description:
        "Lists the person's memories: Self-memory (core), Long-term memory (long), Inboxes (short) and " +
        "Boards (working), with their ids.",
      inputSchema: z.object({
        workspace_id: IdSchema.optional(),
        ...identityArgs,
      }),
      annotations: READ,
    },
    async ({ workspace_id, identity, hat }) =>
      toToolResult(
        await (
          await runFor(identity ?? hat)
        )((ctx) => entries.listMemories(ctx, workspace_id)),
      ),
  );
}
