// A person's new version of an entry (D22): new text, kind, summary or memory type. Nothing is
// edited in place; every version is kept in entry_versions. Only a person revises; an agent
// suggests a type through an approval item instead (D54, D57).
import type { Actor } from "@sky-brain/shared/actor";
import { fallbackSummary, type ReviseRequest } from "@sky-brain/shared/memory";
import { and, eq } from "drizzle-orm";
import { writeAudit } from "@sky-brain/db/audit";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import { entries, entryVersions } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  assertEvidence,
  assertMayWrite,
  assertSkill,
  findEntry,
  quarantineReason,
  refuseSecretsIn,
  versionOf,
  type EntryRow,
} from "./entries-service.ts";

/** A person's new version: new text, kind or summary. Their text is approved unless held. */
export function reviseEntry(
  db: Db,
  actor: Actor & { kind: "human" },
  entryId: string,
  body: ReviseRequest,
  now: Date,
): Promise<EntryRow> {
  return db.transaction((tx) => reviseInTx(tx, actor, entryId, body, now));
}

/** `reviseEntry` inside the caller's transaction (an approval applies a suggested type, D57). */
export async function reviseInTx(
  tx: DbOrTx,
  actor: Actor & { kind: "human" },
  entryId: string,
  body: ReviseRequest,
  now: Date,
): Promise<EntryRow> {
  const { entry, memory, role } = await findEntry(tx, actor, entryId);
  assertMayWrite(actor, memory, role);
  const title = body.title ?? entry.title;
  const text = body.body ?? entry.body;
  const textChanged = title !== entry.title || text !== entry.body;
  const summaryGiven = body.summary !== undefined;
  const summary = summaryGiven
    ? body.summary!
    : textChanged
      ? fallbackSummary(title, text)
      : entry.summary;
  const summarySource = summaryGiven
    ? "writer"
    : textChanged
      ? "fallback"
      : entry.summarySource;
  const questions = body.questions ?? entry.questions;
  const refs = body.refs ?? entry.refs;
  const kind = body.kind ?? entry.kind;
  if (
    entry.source !== "human" &&
    entry.source !== "agent" &&
    kind !== "external"
  ) {
    throw new HttpError(
      400,
      "external_kind",
      "Text from the web or an import is kind external.",
      {
        field: "kind",
      },
    );
  }
  const memoryType =
    body.memory_type === undefined ? entry.memoryType : body.memory_type;
  const forAgent =
    body.for_agent === undefined ? entry.forAgent : body.for_agent;
  assertEvidence(kind, refs);
  assertSkill(memoryType, forAgent);
  refuseSecretsIn({ title, body: text, summary, questions, refs });
  const onlySorting = Object.entries(body).every(
    ([key, value]) =>
      value === undefined || key === "memory_type" || key === "for_agent",
  );
  const reason = quarantineReason("human", {
    title,
    body: text,
    summary,
    questions,
  });

  {
    const next: EntryRow = {
      ...entry,
      version: entry.version + 1,
      kind,
      topic: body.topic === undefined ? entry.topic : body.topic,
      memoryType,
      forAgent,
      title,
      body: text,
      summary,
      summarySource,
      questions,
      refs,
      // Sorting an entry (only its type or skill tag) is not vetting its text: the trust stays.
      trust: onlySorting
        ? entry.trust
        : reason !== undefined
          ? "quarantined"
          : "approved",
      quarantinedBecause: onlySorting
        ? entry.quarantinedBecause
        : (reason ?? null),
    };
    await tx.insert(entryVersions).values({
      ...versionOf(next, now),
      authorKind: "human",
      author: actor.user_id,
    });
    const [row] = await tx
      .update(entries)
      .set({
        version: next.version,
        kind: next.kind,
        topic: next.topic,
        memoryType: next.memoryType,
        forAgent: next.forAgent,
        title: next.title,
        body: next.body,
        summary: next.summary,
        summarySource: next.summarySource,
        questions: next.questions,
        refs: next.refs,
        trust: next.trust,
        quarantinedBecause: next.quarantinedBecause,
      })
      .where(and(eq(entries.id, entry.id), eq(entries.version, entry.version)))
      .returning();
    if (!row) {
      throw new HttpError(
        409,
        "stale_version",
        "Someone else changed this entry; read it again.",
      );
    }
    await writeAudit(tx, {
      workspaceId: entry.workspaceId,
      actor: `human:${actor.user_id}`,
      action: "entry.revise",
      targetId: entry.id,
      details: {
        version: next.version,
        trust: next.trust,
        kind,
        ...(memoryType ? { memory_type: memoryType } : {}),
      },
    });
    return row;
  }
}
