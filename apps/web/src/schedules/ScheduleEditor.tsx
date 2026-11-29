// Edit one Keeper's schedule (D65): a preset, never a cron string. Every few hours, daily at a
// time, weekly on chosen days at a time, or only when there is work, with a live preview of the
// next run in the person's time zone.
import { Button, Select, TextField } from "panel-frame-ui";
import { useState } from "react";
import {
  describeSchedule,
  EVERY_HOURS,
  nextSlot,
  ScheduleSchema,
  type Schedule,
  type ScheduleKind,
} from "@sky-brain/shared/keeper-schedule";

const KINDS: { value: ScheduleKind; label: string }[] = [
  { value: "hourly", label: "Every few hours" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "none", label: "Only when there is work" },
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatWhen(iso: string | null, timeZone: string): string {
  if (!iso) return "Not planned";
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function ScheduleEditor(props: {
  schedule: Schedule;
  timeZone: string;
  onSave: (schedule: Schedule) => void;
  onCancel: () => void;
}) {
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
        label="Runs"
        value={draft.kind}
        onValueChange={(kind) => set({ kind: kind as ScheduleKind })}
        options={KINDS}
      />
      {draft.kind === "hourly" && (
        <Select
          label="Every"
          value={String(draft.every_hours)}
          onValueChange={(n) => set({ every_hours: Number(n) })}
          options={EVERY_HOURS.map((n) => ({
            value: String(n),
            label: n === 1 ? "hour" : `${n} hours`,
          }))}
        />
      )}
      {(draft.kind === "daily" || draft.kind === "weekly") && (
        <TextField
          label="At"
          type="time"
          value={draft.at}
          onChange={(e) => set({ at: e.target.value })}
        />
      )}
      {draft.kind === "weekly" && (
        <div className="day-chips" role="group" aria-label="Days">
          {DAYS.map((name, d) => (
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
        {valid
          ? `${describeSchedule(draft)}${next ? `. Next: ${formatWhen(next.toISOString(), props.timeZone)}` : ""} (${props.timeZone}).`
          : "Pick at least one day."}
      </p>
      <div className="row">
        <Button disabled={!valid} onClick={() => props.onSave(draft)}>
          Save
        </Button>
        <Button variant="quiet" onClick={props.onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
