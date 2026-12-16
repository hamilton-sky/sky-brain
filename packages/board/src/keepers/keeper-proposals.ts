// Proposed changes to a Keeper's settings (D81). An agent may propose one; it changes nothing by
// itself. Only the person's yes on an approval request applies it, inside that request's
// transaction and through the same code as the Schedules page's own Save (applyKeeperChange).
import type { Actor } from "@sky-brain/shared/actor";
import type {
  KeeperMode,
  KeeperSettingsUpdate,
  KeeperSlug,
  Schedule,
} from "@sky-brain/shared/keeper-schedule";
import { describeSchedule } from "@sky-brain/shared/keeper-schedule";
import type { Role } from "@sky-brain/shared/enums";
import { eq } from "drizzle-orm";
import { auditActor, authorOf, personOf } from "@sky-brain/kernel/actor/keys";
import { writeAudit } from "@sky-brain/db/audit";
import type { DbOrTx } from "@sky-brain/db/client";
import { keeperProposals } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { resolveScope } from "@sky-brain/kernel/scope/resolve-scope";
import { KEEPER_NAMES } from "./keeper-catalog.ts";
import { turnOnKeeper } from "./keeper-jobs.ts";
import {
  keeperState,
  lockKeeper,
  saveKeeper,
  type KeeperState,
} from "./keeper-settings.ts";

type Human = Actor & { kind: "human" };
export type KeeperProposalRow = typeof keeperProposals.$inferSelect;

const MODE_TEXT: Record<KeeperMode, string> = {
  ask: "Ask me",
  auto: "On its own",
  off: "Off",
};

const notFound = () =>
  new HttpError(404, "not_found", "No such Keeper change.");

/**
 * Changes a Keeper as the person (the Schedules page's Save, or their yes to a proposal): saves
 * the row, turns the Keeper's standing goal on when it runs On its own (D65), and audits it.
 */
export async function applyKeeperChange(
  tx: DbOrTx,
  actor: Human,
  workspaceId: string,
  keeper: KeeperSlug,
  change: KeeperSettingsUpdate,
  now: Date,
): Promise<void> {
  await lockKeeper(tx, workspaceId, keeper);
  await saveKeeper(tx, workspaceId, keeper, change, actor.user_id, now);
  if (change.mode === "auto") {
    await turnOnKeeper(tx, actor, workspaceId, keeper, now);
  }
  const who = auditActor(actor);
  await writeAudit(tx, {
    workspaceId,
    actor: who.actor,
    action: "keeper.settings",
    targetId: workspaceId,
    details: { ...who.details, keeper, ...change },
  });
}

const scheduleKey = (s: Schedule) =>
  `${s.kind}/${s.every_hours}/${s.at}/${[...s.days].sort().join(",")}`;

/** The parts of `change` that differ from the Keeper's settings now. */
function differences(change: KeeperSettingsUpdate, now: KeeperState) {
  return {
    mode: change.mode !== undefined && change.mode !== now.mode,
    schedule:
      change.schedule !== undefined &&
      scheduleKey(change.schedule) !== scheduleKey(now.schedule),
    paused: change.paused !== undefined && change.paused !== now.paused,
  };
}

/** A new proposal in a brain the caller may write (the caller checks). 409 when nothing changes. */
export async function insertKeeperProposal(
  tx: DbOrTx,
  actor: Actor,
  workspaceId: string,
  keeper: KeeperSlug,
  change: KeeperSettingsUpdate,
  now: Date,
): Promise<KeeperProposalRow> {
  const diff = differences(change, await keeperState(tx, workspaceId, keeper));
  if (!diff.mode && !diff.schedule && !diff.paused) {
    throw new HttpError(
      409,
      "invalid_state",
      "The Keeper is already set that way; nothing would change.",
    );
  }
  const [row] = await tx
    .insert(keeperProposals)
    .values({
      workspaceId,
      keeper,
      change,
      authorKind: actor.kind,
      author: authorOf(actor),
      onBehalfOf: personOf(actor),
      createdAt: now,
    })
    .returning();
  const who = auditActor(actor);
  await writeAudit(tx, {
    workspaceId,
    actor: who.actor,
    action: "keeper.propose",
    targetId: row!.id,
    details: { ...who.details, keeper, ...change },
  });
  return row!;
}

/** One proposal in a brain the caller's person is a member of; 404 for anything else. */
export async function findKeeperProposal(
  db: DbOrTx,
  actor: Actor,
  id: string,
  forUpdate = false,
): Promise<{ proposal: KeeperProposalRow; role: Role }> {
  const query = db
    .select()
    .from(keeperProposals)
    .where(eq(keeperProposals.id, id));
  const [proposal] = await (forUpdate ? query.for("update") : query);
  if (!proposal) throw notFound();
  const scope = await resolveScope(db, actor, {
    workspace_id: proposal.workspaceId,
  }).catch(() => {
    throw notFound();
  });
  return { proposal, role: scope.role };
}

/**
 * The state a proposal is asked about: its status and the Keeper's settings at that moment, so a
 * change on the Schedules page before the person answers supersedes the request.
 */
export async function keeperProposalPin(
  db: DbOrTx,
  id: string,
): Promise<string | null> {
  const [row] = await db
    .select()
    .from(keeperProposals)
    .where(eq(keeperProposals.id, id));
  if (!row) return null;
  const s = await keeperState(db, row.workspaceId, row.keeper as KeeperSlug);
  return `${row.status}|${s.mode}|${s.paused}|${scheduleKey(s.schedule)}`;
}

/**
 * What the person reads before they answer: the Keeper and each setting that would change, as
 * it is now and as proposed. Fixed server text and the schedule's own words only.
 */
export async function keeperProposalText(
  db: DbOrTx,
  row: KeeperProposalRow,
  was?: Pick<KeeperState, "mode" | "schedule" | "paused">,
): Promise<{ title: string; body: string }> {
  const keeper = row.keeper as KeeperSlug;
  // Once asked, "now" is the settings the person was shown, not what a yes made them.
  const now = was ?? (await keeperState(db, row.workspaceId, keeper));
  const c = row.change;
  const lines: string[] = [];
  if (c.mode !== undefined) {
    lines.push(`Mode: ${MODE_TEXT[now.mode]} → ${MODE_TEXT[c.mode]}`);
  }
  if (c.schedule !== undefined) {
    lines.push(
      `Schedule: ${describeSchedule(now.schedule)} → ${describeSchedule(c.schedule)}`,
    );
  }
  if (c.paused !== undefined) {
    lines.push(
      `Paused: ${now.paused ? "yes" : "no"} → ${c.paused ? "yes" : "no"}`,
    );
  }
  return {
    title: `${KEEPER_NAMES[keeper]}: ${lines.join("; ")}`,
    body: lines.join("\n"),
  };
}

/** The person's answer, inside the approval's transaction: a yes applies the change. */
export async function decideKeeperProposal(
  tx: DbOrTx,
  actor: Human,
  id: string,
  approve: boolean,
  now: Date,
): Promise<void> {
  const { proposal } = await findKeeperProposal(tx, actor, id, true);
  if (proposal.status !== "proposed") {
    throw new HttpError(
      409,
      "invalid_state",
      "This Keeper change was already decided.",
    );
  }
  if (approve) {
    await applyKeeperChange(
      tx,
      actor,
      proposal.workspaceId,
      proposal.keeper as KeeperSlug,
      proposal.change,
      now,
    );
  }
  await tx
    .update(keeperProposals)
    .set({
      status: approve ? "approved" : "rejected",
      decidedBy: actor.user_id,
      decidedAt: now,
    })
    .where(eq(keeperProposals.id, id));
}
