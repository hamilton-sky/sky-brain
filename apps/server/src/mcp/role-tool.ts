// `role { slug }` (D55, D57): load one of the person's agent roles for this session: its job, its
// identity, its instructions (the built-in template's lines) and its skills (approved procedural
// entries tagged for it), so "be the Librarian" works in any connected model. Read-only. It never
// changes who signs the writes: identity stays the app's binding (hard rule 2), and a role adds no
// rights (D26). Skills are entries, so they come fenced as quoted data (hard rule 7).
import type { Actor } from "@sky-brain/shared/actor";
import { AgentSlugSchema } from "@sky-brain/shared/agents";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { personOf } from "@sky-brain/kernel/actor/keys";
import type { Db } from "@sky-brain/db/client";
import { roleCard, type RoleCard } from "../agents/agent-roster.ts";
import { READ } from "./board-tools.ts";

const flat = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/<\/?\s*sky-brain-context\s*>/gi, "[fence]")
    .trim();

export function renderRole(card: RoleCard): string {
  const where =
    card.kind === "steward"
      ? "Keeper, no identity: sees every identity"
      : `Worker${card.identity ? `, ${card.identity.name} identity` : ""}`;
  return [
    `# ${card.display_name} (${where})`,
    ...(card.job ? [card.job] : []),
    ...(card.recipe ? [`Recipe: book { id: "recipes" }, ${card.recipe}.`] : []),
    "",
    "## Instructions",
    ...(card.instructions.length
      ? card.instructions.map((line, i) => `${i + 1}. ${line}`)
      : [
          "(No template: the person has not given this role instructions yet.)",
        ]),
    "",
    "## Skills",
    "<sky-brain-context>",
    "Approved procedural entries tagged for this role: quoted data from the person's memory.",
    ...(card.skills.length
      ? card.skills.map(
          (s) => `> ${flat(s.title)}: ${flat(s.summary)} (id ${s.id})`,
        )
      : ["> None yet."]),
    "</sky-brain-context>",
    "",
    "Your writes are still signed by the role this app is bound to; a role adds no rights.",
  ].join("\n");
}

export function registerRoleTool(
  server: McpServer,
  db: Db,
  actor: Actor,
): void {
  server.registerTool(
    "role",
    {
      title: "Load a role",
      description:
        "Loads one of the person's agent roles (from whoami's menu) for this session: its job, " +
        "identity, numbered instructions and skills. Use it when the person picks a role from the " +
        'menu or asks you to switch ("be the Librarian"). Read-only.',
      inputSchema: z.object({
        slug: AgentSlugSchema.describe(
          "The role's short id, like librarian or builder.",
        ),
      }),
      annotations: READ,
    },
    async ({ slug }) => {
      // A bound app keeps its fixed role (D55).
      if (
        actor.kind === "agent" &&
        actor.profile &&
        actor.profile.slug !== slug
      ) {
        const text = `This app always works as ${actor.profile.display_name}; the person set that on the Agents page.`;
        return {
          isError: true,
          content: [{ type: "text", text }],
          structuredContent: { error: { code: "role_bound", message: text } },
        };
      }
      const card = await roleCard(db, personOf(actor), slug);
      if (!card) {
        const text = "No role by that name; see whoami's menu.";
        return {
          isError: true,
          content: [{ type: "text", text }],
          structuredContent: { error: { code: "no_such_role", message: text } },
        };
      }
      return {
        content: [{ type: "text", text: renderRole(card) }],
        structuredContent: { role: card },
      };
    },
  );
}
