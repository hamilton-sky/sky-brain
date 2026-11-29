import { describe, expect, it } from "vitest";
import {
  describeSchedule,
  dueSlot,
  isQuietHour,
  nextSlot,
  type Schedule,
} from "./keeper-schedule.ts";

const base = { every_hours: 1, at: "08:00", days: [] as number[] };
const daily: Schedule = { ...base, kind: "daily", at: "03:00" };
const TZ = "Asia/Jerusalem";

describe("keeper schedules", () => {
  it("a daily slot is due once in the local time zone, and missed slots collapse", () => {
    // 03:00 in Jerusalem on 29 Nov is 01:00 UTC.
    const now = new Date("2026-11-29T01:20:00Z");
    expect(
      dueSlot(daily, TZ, new Date("2026-11-28T00:00:00Z"), now)?.toISOString(),
    ).toBe("2026-11-29T01:00:00.000Z");
    // Already run at that slot: nothing due.
    expect(
      dueSlot(daily, TZ, new Date("2026-11-29T01:00:00Z"), now),
    ).toBeNull();
    // Three days missed: only the newest slot is due.
    expect(
      dueSlot(daily, TZ, new Date("2026-11-20T00:00:00Z"), now)?.toISOString(),
    ).toBe("2026-11-29T01:00:00.000Z");
  });

  it("weekly runs only on its days; next slot is in the future", () => {
    const weekly: Schedule = {
      ...base,
      kind: "weekly",
      at: "18:00",
      days: [0],
    };
    const now = new Date("2026-11-29T12:00:00Z"); // Sunday 14:00 in Jerusalem
    expect(nextSlot(weekly, TZ, now)?.toISOString()).toBe(
      "2026-11-29T16:00:00.000Z",
    );
    expect(
      dueSlot(weekly, TZ, new Date("2026-11-25T00:00:00Z"), now),
    ).toBeNull();
  });

  it("every N hours runs on local hours divisible by N", () => {
    const every6: Schedule = { ...base, kind: "hourly", every_hours: 6 };
    const next = nextSlot(every6, "UTC", new Date("2026-11-29T07:30:00Z"));
    expect(next?.toISOString()).toBe("2026-11-29T12:00:00.000Z");
  });

  it("DST: a New York daily 08:00 stays 08:00 local across the change", () => {
    const at8: Schedule = { ...base, kind: "daily", at: "08:00" };
    expect(
      nextSlot(
        at8,
        "America/New_York",
        new Date("2026-03-07T20:00:00Z"),
      )?.toISOString(),
    ).toBe("2026-03-08T12:00:00.000Z");
    expect(
      nextSlot(
        at8,
        "America/New_York",
        new Date("2026-03-06T20:00:00Z"),
      )?.toISOString(),
    ).toBe("2026-03-07T13:00:00.000Z");
  });

  it("none never runs; descriptions and quiet hours", () => {
    expect(nextSlot({ ...base, kind: "none" }, TZ, new Date())).toBeNull();
    expect(describeSchedule(daily)).toBe("Daily at 03:00");
    expect(
      describeSchedule({ ...base, kind: "weekly", at: "18:00", days: [3, 0] }),
    ).toBe("Sun, Wed at 18:00");
    expect(isQuietHour(new Date("2026-11-29T21:00:00Z"), TZ)).toBe(true); // 23:00
    expect(isQuietHour(new Date("2026-11-29T10:00:00Z"), TZ)).toBe(false);
  });
});
