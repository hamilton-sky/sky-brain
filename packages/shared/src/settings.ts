// A person's own interface choices (D78), on the account so their devices agree. Only the
// person changes them; an agent never does.
import { z } from "zod";
import { LANGUAGES } from "./languages.ts";

export const PersonSettingsSchema = z.object({
  /** null: no pick yet, each browser follows its own languages. */
  language: z.enum(LANGUAGES).nullable(),
});
export type PersonSettings = z.infer<typeof PersonSettingsSchema>;

/** `PATCH /api/v1/me/settings`: the choices to change; the rest stay as they are. */
export const PersonSettingsUpdateSchema =
  PersonSettingsSchema.partial().strict();
