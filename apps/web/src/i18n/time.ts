// Times in the person's language (D78): the browser's Intl words ("5 min. ago", "לפני 5 דק׳",
// "yesterday"), so no catalog needs them.
import { useLocale } from "panel-frame-ui";
import { useCallback } from "react";

/** How long ago `iso` was: now, minutes, hours, days, then the date itself after a week. */
export function ago(iso: string, now: Date | number, language: string): string {
  const at = Date.parse(iso);
  const ms = (typeof now === "number" ? now : now.getTime()) - at;
  const mins = Math.max(0, Math.round(ms / 60_000));
  const rtf = new Intl.RelativeTimeFormat(language, {
    numeric: "auto",
    style: "short",
  });
  if (mins < 1) return rtf.format(0, "second");
  if (mins < 60) return rtf.format(-mins, "minute");
  const hours = Math.round(mins / 60);
  if (hours < 24) return rtf.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 7) return rtf.format(-days, "day");
  return new Intl.DateTimeFormat(language, {
    month: "short",
    day: "numeric",
  }).format(at);
}

/** `ago` in the person's language. */
export function useAgo(): (iso: string, now: Date | number) => string {
  const { language } = useLocale();
  return useCallback(
    (iso: string, now: Date | number) => ago(iso, now, language),
    [language],
  );
}

/** A date and time in the person's language. */
export function useDateTime(): (
  at: Date | number | string,
  options?: Intl.DateTimeFormatOptions,
) => string {
  const { language } = useLocale();
  return useCallback(
    (at, options = { dateStyle: "medium", timeStyle: "short" }) =>
      new Intl.DateTimeFormat(language, options).format(new Date(at)),
    [language],
  );
}
