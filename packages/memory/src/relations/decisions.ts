// What the brain currently believes (D84): each decision with its state (current, replaced,
// contradicted, expired, proposed) and the entries behind that state. Only approved relations
// between approved entries change a state; a related entry the caller may not read is left out, so
// the view never leaks another identity's titles (D80).
import type { Actor } from "@sky-brain/shared/actor";
import type {
  DecisionState,
  DecisionView,
  DecisionsQuery,
} from "@sky-brain/shared/relations";
import type { HealthFinding } from "@sky-brain/shared/health";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { CallContext } from "@sky-brain/kernel/actor/call-context";
import type { DbOrTx } from "@sky-brain/db/client";
import { entries, memories, members } from "@sky-brain/db/schema";
import type { EntryRow } from "../entries-service.ts";
import {
  entryInScope,
  entryTrustVisible,
  memberOfEntryWorkspace,
} from "../entry-visibility.ts";
import { workspaceRoles, defaultWorkspace } from "../memories.ts";
import { searchEntries } from "../search.ts";
import { relationsOf, relationWire, type RelationRow } from "./relations.ts";

/** Entries of one brain the caller may read, by id. */
async function readable(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  where: ReturnType<typeof and>,
  limit: number,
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
        where,
      ),
    )
    .orderBy(desc(entries.updatedAt))
    .limit(limit)
    .then((rows) => rows.map((r) => r.entry));
}

/** One decision's state from the relations around it. */
function stateOf(
  e: EntryRow,
  rels: RelationRow[],
  approved: Map<string, EntryRow>,
  now: Date,
): Pick<DecisionView, "state" | "because" | "valid_until"> {
  const live = rels.filter((r) => r.status === "approved");
  const until =
    live.find((r) => r.relation === "valid_until" && r.fromEntryId === e.id)
      ?.until ?? null;
  const by = (r: RelationRow, other: string) => ({
    entry_id: other,
    title: approved.get(other)?.title ?? "",
    reason: r.reason,
  });
  const valid_until = until?.toISOString() ?? null;
  if (e.trust !== "approved")
    return { state: "proposed", because: [], valid_until };
  const replacedBy = live.filter(
    (r) =>
      r.relation === "replaces" &&
      r.toEntryId === e.id &&
      approved.has(r.fromEntryId),
  );
  if (replacedBy.length > 0) {
    return {
      state: "replaced",
      because: replacedBy.map((r) => by(r, r.fromEntryId)),
      valid_until,
    };
  }
  if (until && +until <= +now)
    return { state: "expired", because: [], valid_until };
  const replacedIds = new Set(
    live
      .filter((r) => r.relation === "replaces")
      .flatMap((r) => [r.fromEntryId, r.toEntryId]),
  );
  const against = live.filter((r) => {
    if (r.relation !== "contradicts") return false;
    const other =
      r.fromEntryId === e.id
        ? r.toEntryId
        : r.toEntryId === e.id
          ? r.fromEntryId
          : null;
    return (
      other !== null &&
      approved.has(other) &&
      !(replacedIds.has(other) && replacedIds.has(e.id))
    );
  });
  if (against.length > 0) {
    return {
      state: "contradicted",
      because: against.map((r) =>
        by(r, r.fromEntryId === e.id ? r.toEntryId! : r.fromEntryId),
      ),
      valid_until,
    };
  }
  return { state: "current", because: [], valid_until };
}

export async function decisionsView(
  db: DbOrTx,
  ctx: CallContext,
  query: DecisionsQuery,
  now: Date,
): Promise<{ workspace_id: string; decisions: DecisionView[] }> {
  const { actor } = ctx;
  const ws = query.workspace_id ?? (await defaultWorkspace(db, actor));
  await workspaceRoles(db, actor, ws);
  const list =
    query.q === undefined
      ? await readable(
          db,
          actor,
          ws,
          and(eq(entries.kind, "decision")),
          query.limit,
        )
      : (
          await searchEntries(
            db,
            actor,
            {
              q: query.q,
              kind: "decision",
              workspace_id: ws,
              limit: query.limit,
            },
            now,
          )
        ).map((h) => h.entry);
  return {
    workspace_id: ws,
    decisions: await viewsOf(db, actor, ws, list, now),
  };
}

async function viewsOf(
  db: DbOrTx,
  actor: Actor,
  ws: string,
  list: EntryRow[],
  now: Date,
): Promise<DecisionView[]> {
  const rels = await relationsOf(
    db,
    ws,
    list.map((e) => e.id),
  );
  const otherIds = [
    ...new Set(
      rels
        .flatMap((r) => [r.fromEntryId, r.toEntryId])
        .filter((x): x is string => !!x),
    ),
  ];
  const seen = otherIds.length
    ? await readable(
        db,
        actor,
        ws,
        and(inArray(entries.id, otherIds)),
        otherIds.length,
      )
    : [];
  const visible = new Set([...seen.map((e) => e.id), ...list.map((e) => e.id)]);
  const approved = new Map(
    [...seen, ...list]
      .filter((e) => e.trust === "approved")
      .map((e) => [e.id, e]),
  );
  const ok = rels.filter(
    (r) =>
      visible.has(r.fromEntryId) &&
      (r.toEntryId === null || visible.has(r.toEntryId)),
  );
  return list.map((e) => {
    const mine = ok.filter(
      (r) => r.fromEntryId === e.id || r.toEntryId === e.id,
    );
    const out = (kind: string) =>
      mine
        .filter(
          (r) =>
            r.status === "approved" &&
            r.relation === kind &&
            r.fromEntryId === e.id,
        )
        .map((r) => r.toEntryId!);
    return {
      entry_id: e.id,
      title: e.title,
      summary: e.summary,
      trust: e.trust,
      updated_at: e.updatedAt.toISOString(),
      ...stateOf(e, mine, approved, now),
      depends_on: out("depends_on"),
      confirmed_by: out("confirmed_by"),
      proposed_relations: mine
        .filter((r) => r.status === "proposed")
        .map(relationWire),
    };
  });
}

/** Health findings about decisions (D82, D84): contradictions, expired ones, relations waiting. */
export async function decisionFindings(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  now: Date,
): Promise<HealthFinding[]> {
  const list = await readable(
    db,
    actor,
    workspaceId,
    and(eq(entries.kind, "decision")),
    200,
  );
  const views = await viewsOf(db, actor, workspaceId, list, now);
  const count = (s: DecisionState) => views.filter((v) => v.state === s);
  const out: HealthFinding[] = [];
  const clash = count("contradicted");
  if (clash.length > 0) {
    out.push({
      code: "decisions_contradicted",
      level: "warn",
      text: `${clash.length} approved decision${clash.length === 1 ? " is" : "s are"} contradicted by another; decide which one holds.`,
      refs: clash.slice(0, 10).map((v) => `entry:${v.entry_id}`),
    });
  }
  const expired = count("expired");
  if (expired.length > 0) {
    out.push({
      code: "decisions_expired",
      level: "warn",
      text: `${expired.length} decision${expired.length === 1 ? " is" : "s are"} past its valid-until date: renew or replace.`,
      refs: expired.slice(0, 10).map((v) => `entry:${v.entry_id}`),
    });
  }
  const waiting = views.flatMap((v) => v.proposed_relations);
  const unique = [...new Map(waiting.map((r) => [r.id, r])).values()];
  if (unique.length > 0) {
    out.push({
      code: "relations_proposed",
      level: "warn",
      text: `${unique.length} decision link${unique.length === 1 ? "" : "s"} proposed by agents wait for you.`,
      refs: unique.slice(0, 10).map((r) => `relation:${r.id}`),
    });
  }
  return out;
}
