// A person's own interface choices (D78), one row per person, re-exported from schema.ts. Kept
// on the account so every device they sign in on agrees. Only that person reads or writes it.
import { pgTable, text } from "drizzle-orm/pg-core";
import { at } from "./columns.ts";

export const personSettings = pgTable("person_settings", {
  userId: text("user_id").primaryKey(),
  /** One of LANGUAGES in packages/shared/src/languages.ts; null: follow each browser. */
  language: text("language"),
  updatedAt: at("updated_at").notNull().defaultNow(),
});
