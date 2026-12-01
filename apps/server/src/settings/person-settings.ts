// Reads and writes a person's own interface choices (D78). The user id always comes from the
// caller's session (hard rule 2); a person reaches only their own row.
import { eq } from "drizzle-orm";
import type { PersonSettings } from "@sky-brain/shared/settings";
import { isLanguage } from "@sky-brain/shared/languages";
import type { Db } from "@sky-brain/db/client";
import { personSettings } from "@sky-brain/db/schema";

const NONE: PersonSettings = { language: null };

export async function settingsOf(
  db: Db,
  userId: string,
): Promise<PersonSettings> {
  const [row] = await db
    .select({ language: personSettings.language })
    .from(personSettings)
    .where(eq(personSettings.userId, userId));
  // A language no longer offered reads as no pick.
  return row && isLanguage(row.language) ? { language: row.language } : NONE;
}

export async function saveSettings(
  db: Db,
  userId: string,
  change: Partial<PersonSettings>,
): Promise<PersonSettings> {
  const next = { ...(await settingsOf(db, userId)), ...change };
  await db
    .insert(personSettings)
    .values({ userId, language: next.language })
    .onConflictDoUpdate({
      target: personSettings.userId,
      set: { language: next.language, updatedAt: new Date() },
    });
  return next;
}
