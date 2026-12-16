// Memory's part of the health report (D82): an Inbox backlog, proposals nobody decided, items
// about to fade unread, duplicates, claims without evidence, old hypotheses and open questions.
// Every query keeps the entry rules every read keeps (membership, identity, Self-memory), and an
// agent sees only proposed and approved entries, as in search.
import {
  HEALTH_LIMITS as L,
  type HealthFinding,
} from "@sky-brain/shared/health";
import type { Actor } from "@sky-brain/shared/actor";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, memories, members } from "@sky-brain/db/schema";
import { dropCopiedOriginals } from "./copies.ts";
import type { EntryRow } from "./entries-service.ts";
import {
  entryInScope,
  entryTrustVisible,
  memberOfEntryWorkspace,
} from "./entry-visibility.ts";

const DAY = 86_400_000;
const FADE_WARN_DAYS = 2;
const HYPOTHESIS_OLD_DAYS = 30;
const SCAN = 500;

const days = (ms: number) => Math.max(1, Math.round(ms / DAY));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The newest live entries of one brain the caller may read. */
async function liveEntries(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
): Promise<EntryRow[]> {
  return db
    .select({ entry: entries })
    .from(entries)
    .innerJoin(memories, eq(memories.id, entries.memoryId))
    .innerJoin(members, memberOfEntryWorkspace(actor))
    .where(
      and(
        eq(entries.workspaceId, workspaceId),
        inArray(entries.trust, ["proposed", "approved"]),
        entryInScope(actor),
        entryTrustVisible(actor),
      ),
    )
    .orderBy(desc(entries.seq))
    .limit(SCAN)
    .then((rows) => rows.map((r) => r.entry));
}

/** Findings about what is stored: backlog, stale proposals, fading items, duplicates, evidence. */
export async function memoryFindings(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  now: Date,
): Promise<HealthFinding[]> {
  const rows = dropCopiedOriginals(
    await liveEntries(db, actor, workspaceId),
    (e) => e,
  );
  const out: HealthFinding[] = [];
  const proposed = rows.filter((e) => e.trust === "proposed");

  const inbox = proposed.filter((e) => e.layer === "short");
  if (inbox.length > L.inboxBacklog) {
    out.push({
      code: "inbox_backlog",
      level: "warn",
      text: `${inbox.length} Inbox items wait for a decision (more than ${L.inboxBacklog}).`,
      refs: inbox.slice(0, 10).map((e) => `entry:${e.id}`),
    });
  }

  const stale = proposed.filter(
    (e) => +now - +e.createdAt >= L.proposalStaleDays * DAY,
  );
  if (stale.length > 0) {
    const oldest = stale[stale.length - 1]!;
    out.push({
      code: "proposals_stale",
      level: "warn",
      text: `${plural(stale.length, "proposal")} undecided for over ${L.proposalStaleDays} days, the oldest ${days(+now - +oldest.createdAt)} days.`,
      refs: stale.slice(0, 10).map((e) => `entry:${e.id}`),
    });
  }

  const fading = inbox.filter(
    (e) =>
      e.expiresAt !== null &&
      +e.expiresAt > +now &&
      +e.expiresAt - +now <= FADE_WARN_DAYS * DAY,
  );
  if (fading.length > 0) {
    out.push({
      code: "inbox_fading",
      level: "warn",
      text: `${plural(fading.length, "Inbox item")} will fade within ${FADE_WARN_DAYS} days without a decision.`,
      refs: fading.slice(0, 10).map((e) => `entry:${e.id}`),
    });
  }

  const byTitle = new Map<string, EntryRow[]>();
  for (const e of rows) {
    const key = e.title.trim().toLowerCase().replace(/\s+/g, " ");
    byTitle.set(key, [...(byTitle.get(key) ?? []), e]);
  }
  for (const group of byTitle.values()) {
    if (group.length < 2) continue;
    out.push({
      code: "duplicates",
      level: "warn",
      text: `${group.length} entries share the title "${group[0]!.title}": merge or link them.`,
      refs: group.slice(0, 5).map((e) => `entry:${e.id}`),
    });
  }

  const bare = proposed.filter(
    (e) =>
      e.authorKind === "agent" &&
      (e.kind === "fact" || e.kind === "decision") &&
      e.refs.length === 0,
  );
  if (bare.length > 0) {
    out.push({
      code: "claims_without_evidence",
      level: "warn",
      text: `${plural(bare.length, "agent claim")} (facts or decisions) cite no evidence.`,
      refs: bare.slice(0, 10).map((e) => `entry:${e.id}`),
    });
  }

  const oldGuess = rows.filter(
    (e) =>
      e.trust === "approved" &&
      e.kind === "hypothesis" &&
      +now - +e.updatedAt >= HYPOTHESIS_OLD_DAYS * DAY,
  );
  if (oldGuess.length > 0) {
    out.push({
      code: "hypotheses_unchecked",
      level: "warn",
      text: `${plural(oldGuess.length, "hypothesis")} kept for over ${HYPOTHESIS_OLD_DAYS} days without being confirmed or dropped.`,
      refs: oldGuess.slice(0, 10).map((e) => `entry:${e.id}`),
    });
  }
  return out;
}

/** Questions the brain holds with no answer pointing at them (topic question, no answer ref). */
export async function knowledgeFindings(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  now: Date,
): Promise<HealthFinding[]> {
  const rows = await liveEntries(db, actor, workspaceId);
  const answered = new Set<string>();
  for (const e of rows) {
    if (e.topic !== "answer") continue;
    for (const ref of e.refs) {
      if (ref.startsWith("entry:")) answered.add(ref.slice(6).toLowerCase());
    }
  }
  const open = rows.filter(
    (e) => e.topic === "question" && !answered.has(e.id.toLowerCase()),
  );
  return open.slice(0, 20).map((e) => ({
    code: "open_question",
    level: "warn" as const,
    text: `Open question for ${days(+now - +e.createdAt)} days: ${e.title}`,
    refs: [`entry:${e.id}`],
  }));
}
