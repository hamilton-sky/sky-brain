// Rows for tests in any package, inserted directly: no trust rules, no guards. Tests only.
import type { Role } from "@sky-brain/shared/enums";
import { normalizeGitRemote } from "@sky-brain/shared/git-remote";
import type { Db } from "./client.ts";
import { features, members, projects, workspaces } from "./schema.ts";

/** A workspace and its members, without the default memories (memory's seedWorkspace adds them). */
export async function seedBareWorkspace(
  db: Db,
  opts: { name: string; members?: { userId: string; role: Role }[] },
): Promise<{ id: string }> {
  const [ws] = await db
    .insert(workspaces)
    .values({ name: opts.name })
    .returning({ id: workspaces.id });
  const id = ws!.id;
  if (opts.members?.length) {
    await db
      .insert(members)
      .values(opts.members.map((m) => ({ workspaceId: id, ...m })));
  }
  return { id };
}

export async function seedProject(
  db: Db,
  opts: { workspaceId: string; slug: string; name: string; gitRemote?: string },
): Promise<{ id: string; gitRemote: string | null }> {
  let gitRemote: string | null = null;
  if (opts.gitRemote !== undefined) {
    gitRemote = normalizeGitRemote(opts.gitRemote);
    if (gitRemote === null) {
      throw new Error(
        `seedProject: cannot normalize git remote "${opts.gitRemote}"`,
      );
    }
  }
  const [row] = await db
    .insert(projects)
    .values({
      workspaceId: opts.workspaceId,
      slug: opts.slug,
      name: opts.name,
      gitRemote,
    })
    .returning({ id: projects.id, gitRemote: projects.gitRemote });
  return row!;
}

export async function seedFeature(
  db: Db,
  opts: { projectId: string; slug: string; name: string },
): Promise<{ id: string }> {
  const [row] = await db
    .insert(features)
    .values(opts)
    .returning({ id: features.id });
  return row!;
}
