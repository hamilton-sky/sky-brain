// Approval items of kind `keeper_change` (D81): a proposed change to a Keeper's settings. Asking
// pins the proposal and the Keeper's settings at that moment; the person's yes applies it through
// the Schedules page's own code, and a change on that page before they answer supersedes it.
import type { Actor } from "@sky-brain/shared/actor";
import type { ItemAction } from "@sky-brain/shared/approvals";
import type { Role } from "@sky-brain/shared/enums";
import type { DbOrTx } from "@sky-brain/db/client";
import type { PinnedItem } from "@sky-brain/db/schema";
import { HttpError } from "@sky-brain/kernel/http/http-error";
import {
  decideKeeperProposal,
  findKeeperProposal,
  keeperProposalPin,
  keeperProposalText,
} from "@sky-brain/board/keepers/keeper-proposals";
import { keeperState } from "@sky-brain/board/keepers/keeper-settings";
import type { KeeperSlug } from "@sky-brain/shared/keeper-schedule";

/** A proposal still waiting, in a brain the caller may see; 404 or 409 otherwise. */
export async function resolveKeeperItem(
  db: DbOrTx,
  actor: Actor,
  id: string,
): Promise<{ workspaceId: string; role: Role; item: PinnedItem }> {
  const { proposal, role } = await findKeeperProposal(db, actor, id);
  if (proposal.status !== "proposed") {
    throw new HttpError(
      409,
      "invalid_state",
      "Only a proposed Keeper change waits for approval.",
      { field: `item:${id}` },
    );
  }
  const { mode, schedule, paused } = await keeperState(
    db,
    proposal.workspaceId,
    proposal.keeper as KeeperSlug,
  );
  return {
    workspaceId: proposal.workspaceId,
    role,
    item: {
      kind: "keeper_change",
      id,
      pin: (await keeperProposalPin(db, id))!,
      keeperWas: { mode, schedule, paused },
    },
  };
}

/** The item as the reader sees it now: the change, and the proposal's status as its state. */
export async function keeperItemNow(
  db: DbOrTx,
  actor: Actor,
  workspaceId: string,
  item: PinnedItem,
) {
  const { proposal } = await findKeeperProposal(db, actor, item.id);
  if (proposal.workspaceId !== workspaceId) {
    throw new HttpError(404, "not_found", "No such approval request.");
  }
  const text = await keeperProposalText(db, proposal, item.keeperWas);
  return {
    title: text.title,
    state: proposal.status,
    archived: false,
    memoryId: null,
    entry: undefined,
    proposal: { body: text.body, refs: [] as string[] },
  };
}

/** The person's decision on one item, in the approval's transaction. */
export async function applyKeeperItem(
  tx: DbOrTx,
  actor: Actor & { kind: "human" },
  item: PinnedItem,
  action: Exclude<ItemAction, "skip">,
  now: Date,
): Promise<PinnedItem> {
  await decideKeeperProposal(tx, actor, item.id, action === "approve", now);
  return { ...item, outcome: action === "approve" ? "approved" : "rejected" };
}
