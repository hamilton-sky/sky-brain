// Edit one Keeper's schedule (D65): a preset, never a cron string. Every few hours, daily at a
// time, weekly on chosen days at a time, or only when there is work, with a live preview of the
// next run in the person's time zone.
import { Button, Select, TextField, useLocale } from "panel-frame-ui";
import { useState } from "react";
import {
  EVERY_HOURS,
  nextSlot,
  ScheduleSchema,
  type Schedule,
  type ScheduleKind,
} from "@sky-brain/shared/keeper-schedule";
import { useT } from "../i18n/index.ts";
import { formatWhen, scheduleText, weekdays } from "./scheduleText.ts";

const KINDS: ScheduleKind[] = ["hourly", "daily", "weekly", "none"];

export function ScheduleEditor(props: {
  schedule: Schedule;
  timeZone: string;
  onSave: (schedule: Schedule) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const { language } = useLocale();
  const [draft, setDraft] = useState<Schedule>(props.schedule);
  const valid = ScheduleSchema.safeParse(draft).success;
  const next = valid ? nextSlot(draft, props.timeZone, new Date()) : null;
  const set = (change: Partial<Schedule>) => setDraft({ ...draft, ...change });
  const toggleDay = (d: number) =>
    set({
      days: draft.days.includes(d)
        ? draft.days.filter((x) => x !== d)
        : [...draft.days, d].sort(),
    });

  return (
    <div className="form schedule-editor">
      <Select
        label={t("schedule.runs")}
        value={draft.kind}
        onValueChange={(kind) => set({ kind: kind as ScheduleKind })}
        options={KINDS.map((value) => ({
          value,
          label: t(`schedule.kind.${value}`),
        }))}
      />
      {draft.kind === "hourly" && (
        <Select
          label={t("schedule.every")}
          value={String(draft.every_hours)}
          onValueChange={(n) => set({ every_hours: Number(n) })}
          options={EVERY_HOURS.map((n) => ({
            value: String(n),
            label: t("schedule.hours", { count: n }),
          }))}
        />
      )}
      {(draft.kind === "daily" || draft.kind === "weekly") && (
        <TextField
          label={t("schedule.at")}
          type="time"
          value={draft.at}
          onChange={(e) => set({ at: e.target.value })}
        />
      )}
      {draft.kind === "weekly" && (
        <div className="day-chips" role="group" aria-label={t("schedule.days")}>
          {weekdays(language).map((name, d) => (
            <button
              key={name}
              type="button"
              className="day-chip"
              aria-pressed={draft.days.includes(d)}
              onClick={() => toggleDay(d)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <p className="muted small" aria-live="polite">
        {!valid
          ? t("schedule.pickDay")
          : t(next ? "schedule.previewNext" : "schedule.preview", {
              text: scheduleText(draft, t, language),
              when: next
                ? formatWhen(next.toISOString(), props.timeZone, language)
                : "",
              zone: props.timeZone,
            })}
      </p>
      <div className="row">
        <Button disabled={!valid} onClick={() => props.onSave(draft)}>
          {t("common.save")}
        </Button>
        <Button variant="quiet" onClick={props.onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}
