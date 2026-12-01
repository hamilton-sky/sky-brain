// Names that come from server data (role templates, identity examples) but have words in the
// catalog: shown in the person's language when the catalog knows them, else as the server wrote.
import { isKey, type T } from "./index.ts";

/** A role template's name; a role named otherwise shows as named. */
export function roleName(slug: string, name: string, t: T): string {
  const key = `role.${slug}`;
  return isKey(key) ? t(key) : name;
}

/** A role template's job line. */
export function roleJob(slug: string, job: string, t: T): string {
  const key = `role.${slug}.job`;
  return isKey(key) ? t(key) : job;
}
