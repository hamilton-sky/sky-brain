// An identity's id (hats.slug) from the name a person types.

/**
 * Lowercase Latin letters and digits joined by dashes, at most 40. A name with no Latin letters
 * (Hebrew, Arabic, Russian) gets a made-up id from `made`, since ids are lowercase Latin
 * (hats_slug_format); the name itself is kept as typed.
 */
export function toSlug(name: string, made = Date.now()): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || (name.trim() ? `identity-${made.toString(36)}` : "");
}
