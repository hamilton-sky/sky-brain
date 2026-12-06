// An identity-scoped workspace member can see only rows tagged with one of their identities.
// Null identity_ids means ordinary workspace-wide membership.
import { and, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

export function insideMemberIdentity(
  memberIdentityIds: AnyPgColumn,
  rowIdentityId: AnyPgColumn,
  includeShared = false,
): SQL | undefined {
  return or(
    isNull(memberIdentityIds),
    includeShared ? isNull(rowIdentityId) : undefined,
    and(
      isNotNull(rowIdentityId),
      sql`${rowIdentityId} = any(${memberIdentityIds})`,
    ),
  );
}
