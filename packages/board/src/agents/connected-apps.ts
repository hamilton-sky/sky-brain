import { randomUUID } from "node:crypto";
import { and, eq, notExists, sql } from "drizzle-orm";
import type { Db, DbOrTx } from "@sky-brain/db/client";
import {
  agentBindings,
  hatBindings,
  mcpConnectionGenerations,
  oauthAccessToken,
  oauthConsent,
  oauthRefreshToken,
} from "@sky-brain/db/schema";

export async function mcpConnectionGeneration(
  db: Db,
  person: string,
  clientId: string,
) {
  const [row] = await db
    .select({ generation: mcpConnectionGenerations.generation })
    .from(mcpConnectionGenerations)
    .where(
      and(
        eq(mcpConnectionGenerations.userId, person),
        eq(mcpConnectionGenerations.clientId, clientId),
      ),
    );
  return row?.generation;
}

/** Ignore stale consent rows if an in-flight grant wrote one during disconnect. */
export function currentConsent(db: DbOrTx) {
  return notExists(
    db
      .select({ generation: mcpConnectionGenerations.generation })
      .from(mcpConnectionGenerations)
      .where(
        and(
          eq(mcpConnectionGenerations.userId, oauthConsent.userId),
          eq(mcpConnectionGenerations.clientId, oauthConsent.clientId),
          sql`split_part(${oauthConsent.referenceId}, ':', 2) is distinct from ${mcpConnectionGenerations.generation}::text`,
        ),
      ),
  );
}

/** Hold consent through the binding write so disconnect can remove the binding atomically. */
export async function lockConsent(
  db: DbOrTx,
  person: string,
  clientId: string,
) {
  const [consent] = await db
    .select({ id: oauthConsent.id })
    .from(oauthConsent)
    .where(
      and(
        eq(oauthConsent.userId, person),
        eq(oauthConsent.clientId, clientId),
        currentConsent(db),
      ),
    )
    .limit(1)
    .for("update");
  return consent !== undefined;
}

export function disconnectApp(db: Db, person: string, clientId: string) {
  return db.transaction(async (tx) => {
    const removed = await tx
      .delete(oauthConsent)
      .where(
        and(
          eq(oauthConsent.userId, person),
          eq(oauthConsent.clientId, clientId),
        ),
      )
      .returning({ id: oauthConsent.id });
    if (!removed.length) return false;
    const generation = randomUUID();
    await tx
      .insert(mcpConnectionGenerations)
      .values({
        userId: person,
        clientId,
        generation,
      })
      .onConflictDoUpdate({
        target: [
          mcpConnectionGenerations.userId,
          mcpConnectionGenerations.clientId,
        ],
        set: { generation },
      });
    for (const table of [
      oauthAccessToken,
      oauthRefreshToken,
      agentBindings,
      hatBindings,
    ]) {
      await tx
        .delete(table)
        .where(and(eq(table.userId, person), eq(table.clientId, clientId)));
    }
    return true;
  });
}
