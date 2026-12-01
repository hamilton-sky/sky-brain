// A Keeper's schedule and run times in the person's language (D78). The server's
// describeSchedule is English for agents; the page words it here from the catalog, with weekday
// names from the browser's Intl.
import type { Schedule } from "@sky-brain/shared/keeper-schedule";
import type { T } from "../i18n/index.ts";

/** Short weekday names, Sunday first (Jan 1 2023 was a Sunday). */
export function weekdays(language: string): string[] {
  const fmt = new Intl.DateTimeFormat(language, {
    weekday: "short",
    timeZone: "UTC",
  });
  return [0, 1, 2, 3, 4, 5, 6].map((d) =>
    fmt.format(new Date(Date.UTC(2023, 0, 1 + d))),
  );
}

export function scheduleText(s: Schedule, t: T, language: string): string {
  if (s.kind === "none") return t("schedule.text.none");
  if (s.kind === "hourly")
    return t("schedule.text.hourly", { count: s.every_hours });
  if (s.kind === "daily") return t("schedule.text.daily", { at: s.at });
  const names = weekdays(language);
  const days =
    s.days.length === 7
      ? t("schedule.text.everyDay")
      : [...s.days]
          .sort()
          .map((d) => names[d])
          .join(", ");
  return t("schedule.text.weekly", { days, at: s.at });
}

/** A run time as weekday and hour in the Keepers' time zone. */
export function formatWhen(
  iso: string,
  timeZone: string,
  language: string,
): string {
  return new Intl.DateTimeFormat(language, {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}
