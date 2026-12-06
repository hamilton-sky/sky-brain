import type { DbOrTx } from "@sky-brain/db/client";
import type { PinnedItem } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import { findEntry, type EntryRow } from "@sky-brain/memory/entries-service";
import { entryResponse } from "@sky-brain/memory/wire";
import type { Actor } from "@sky-brain/shared/actor";
import type { ApprovalItem } from "@sky-brain/shared/approvals";

type Review = Pick<
  ApprovalItem,
  | "version_pin"
  | "operation"
  | "proposal"
  | "revision"
  | "conflict"
  | "review_incomplete"
>;

export async function pinApprovedDecision(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  proposalId: string,
  id: string,
) {
  const entry =
    id === proposalId
      ? null
      : await visibleDecision(db, actor, workspaceId, { id });
  if (entry) return { id, version: entry.version };
  throw new HttpError(
    400,
    "invalid_request",
    "Use a visible approved decision in this brain.",
  );
}

async function visibleDecision(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  pin: { id: string; version?: number } | undefined,
) {
  if (!pin) return null;
  try {
    const { entry } = await findEntry(db, actor, pin.id);
    return entry.workspaceId === workspaceId &&
      entry.kind === "decision" &&
      entry.trust === "approved" &&
      (pin.version === undefined || entry.version === pin.version)
      ? entry
      : null;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
}

const reviewText = (entry: EntryRow) => `${entry.title}\n\n${entry.body}`;

export async function reviewEvidence(
  db: DbOrTx,
  actor: Actor,
  item: PinnedItem,
  entry: EntryRow | undefined,
): Promise<Review> {
  if (actor.kind !== "human") return {};
  const review: Review = {
    version_pin: item.pin,
    operation: item.archive
      ? "archive"
      : item.file
        ? "file"
        : item.retype
          ? "retype"
          : "approve",
  };
  const proposalCurrent =
    entry && item.pin === `${entry.trust}|v${entry.version}`;
  if (entry && proposalCurrent) {
    const { entry: visible } = await entryResponse(db, actor, entry, true);
    review.proposal = { body: entry.body, refs: visible.refs };
  }
  if (!entry || (!item.revises && !item.contradicts)) {
    return review;
  }
  const base = await visibleDecision(
    db,
    actor,
    entry.workspaceId,
    item.revises,
  );
  const conflict = await visibleDecision(
    db,
    actor,
    entry.workspaceId,
    item.contradicts,
  );
  if (base && proposalCurrent) {
    review.operation = "revise";
    review.revision = {
      previous: reviewText(base),
      proposed: reviewText(entry),
      base_id: base.id,
      base_version: base.version,
    };
  }
  if (conflict) {
    review.conflict = {
      id: conflict.id,
      title: conflict.title,
      body: conflict.body,
      version: conflict.version,
    };
  }
  if ((item.revises && !review.revision) || (item.contradicts && !conflict)) {
    review.review_incomplete = true;
  }
  return review;
}

export async function reviewPinsCurrent(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  item: PinnedItem,
): Promise<boolean> {
  return (
    (!item.revises ||
      !!(await visibleDecision(db, actor, workspaceId, item.revises))) &&
    (!item.contradicts ||
      !!(await visibleDecision(db, actor, workspaceId, item.contradicts)))
  );
}
