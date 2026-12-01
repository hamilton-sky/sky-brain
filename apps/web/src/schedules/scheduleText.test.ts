import { describe, expect, it } from "vitest";
import type { Schedule } from "@sky-brain/shared/keeper-schedule";
import { translator } from "../i18n/index.ts";
import { scheduleText, weekdays } from "./scheduleText.ts";

const base: Schedule = { kind: "none", every_hours: 1, at: "08:05", days: [] };

describe("scheduleText", () => {
  it("words each kind of schedule in English", () => {
    const t = translator("en");
    expect(scheduleText(base, t, "en")).toBe("Only when there is work");
    expect(scheduleText({ ...base, kind: "hourly" }, t, "en")).toBe(
      "Every hour",
    );
    expect(
      scheduleText({ ...base, kind: "hourly", every_hours: 6 }, t, "en"),
    ).toBe("Every 6 hours");
    expect(scheduleText({ ...base, kind: "daily" }, t, "en")).toBe(
      "Daily at 08:05",
    );
    expect(
      scheduleText({ ...base, kind: "weekly", days: [3, 1] }, t, "en"),
    ).toBe("Mon, Wed at 08:05");
    expect(
      scheduleText(
        { ...base, kind: "weekly", days: [0, 1, 2, 3, 4, 5, 6] },
        t,
        "en",
      ),
    ).toBe("Every day at 08:05");
  });

  it("uses Hebrew words and the dual for two hours", () => {
    const t = translator("he");
    expect(
      scheduleText({ ...base, kind: "hourly", every_hours: 2 }, t, "he"),
    ).toBe("כל שעתיים");
    expect(scheduleText({ ...base, kind: "daily" }, t, "he")).toBe(
      "כל יום בשעה 08:05",
    );
  });

  it("names weekdays from Sunday", () => {
    expect(weekdays("en")[0]).toBe("Sun");
    expect(weekdays("en")).toHaveLength(7);
  });
});
