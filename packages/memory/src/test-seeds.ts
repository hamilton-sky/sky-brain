// Memory rows for tests in memory and the packages above it, inserted directly: no trust rules,
// no guards. Tests only.
import type { AuthorKind, Role } from "@sky-brain/shared/enums";
import type {
  EntryTopic,
  KnowledgeKind,
  MemoryLayer,
  MemoryType,
  TrustLevel,
} from "@sky-brain/shared/memory";
import { and, eq } from "drizzle-orm";
import type { Db } from "@sky-brain/db/client";
import { entries, entryVersions, memories } from "@sky-brain/db/schema";
import { seedBareWorkspace } from "@sky-brain/db/test-seeds";
import { createDefaultMemories } from "./memories.ts";

/** A workspace like a sign-in makes it: About me, the default Inbox and Long-term memory. */
export async function seedWorkspace(
  db: Db,
  opts: { name: string; members?: { userId: string; role: Role }[] },
): Promise<{ id: string }> {
  const ws = await seedBareWorkspace(db, opts);
  await createDefaultMemories(db, ws.id);
  return ws;
}

export interface SeedEntry {
  workspaceId: string;
  /** Default: the workspace's default memory of `layer`. */
  memoryId?: string;
  /** Default `short` (the Inbox). */
  layer?: MemoryLayer;
  kind?: KnowledgeKind;
  topic?: EntryTopic;
  trust?: TrustLevel;
  title: string;
  body: string;
  summary?: string;
  /** Default `human`. */
  authorKind?: AuthorKind;
  /** Default `seed-user`. */
  author?: string;
  expiresAt?: Date;
  memoryType?: MemoryType;
  forAgent?: string;
  /** Default: the author. */
  onBehalfOf?: string;
}

/** One entry and its first version, inserted directly: no trust rules, no guards. */
export async function seedEntry(
  db: Db,
  opts: SeedEntry,
): Promise<{ id: string; memoryId: string }> {
  const layer = opts.layer ?? "short";
  let memoryId = opts.memoryId;
  if (memoryId === undefined) {
    const [m] = await db
      .select({ id: memories.id })
      .from(memories)
      .where(
        and(
          eq(memories.workspaceId, opts.workspaceId),
          eq(memories.layer, layer),
          eq(memories.isDefault, true),
        ),
      );
    memoryId = m!.id;
  }
  const authorKind = opts.authorKind ?? "human";
  const author = opts.author ?? "seed-user";
  const summary = opts.summary ?? opts.title;
  const kind = opts.kind ?? "fact";
  const [row] = await db
    .insert(entries)
    .values({
      workspaceId: opts.workspaceId,
      memoryId,
      layer,
      kind,
      topic: opts.topic ?? null,
      memoryType: opts.memoryType ?? null,
      forAgent: opts.forAgent ?? null,
      trust: opts.trust ?? "approved",
      title: opts.title,
      body: opts.body,
      summary,
      summarySource: "writer",
      authorKind,
      author,
      onBehalfOf: opts.onBehalfOf ?? author,
      source: authorKind,
      quarantinedBecause: opts.trust === "quarantined" ? "seed" : null,
      expiresAt:
        layer === "short"
          ? (opts.expiresAt ?? new Date(Date.now() + 86_400_000))
          : null,
    })
    .returning({ id: entries.id });
  await db.insert(entryVersions).values({
    entryId: row!.id,
    version: 1,
    kind,
    topic: opts.topic ?? null,
    title: opts.title,
    body: opts.body,
    summary,
    summarySource: "writer",
    authorKind,
    author,
  });
  return { id: row!.id, memoryId };
}

/**
 * Ana's brain (Ana owner, Vic viewer) and Zed's brain beside it: the pair isolation tests use to
 * prove one brain cannot read the other (hard rule 4).
 */
export async function seedTwoBrains(
  db: Db,
): Promise<{ ws: string; other: string }> {
  const ws = await seedWorkspace(db, {
    name: "Ana's brain",
    members: [
      { userId: "ana", role: "owner" },
      { userId: "vic", role: "viewer" },
    ],
  });
  const other = await seedWorkspace(db, {
    name: "Zed's brain",
    members: [{ userId: "zed", role: "owner" }],
  });
  return { ws: ws.id, other: other.id };
}
