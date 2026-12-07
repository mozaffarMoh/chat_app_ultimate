import { describe, expect, it } from "vitest";
import { ar } from "date-fns/locale/ar";
import arStrings from "../i18n/locales/ar";
import { createDateFormatter, formatDuration, isDifferentDay } from "./format";

describe("formatDuration", () => {
  it.each([
    [0, "00:00"],
    [5.7, "00:05"],
    [75, "01:15"],
    [3725, "1:02:05"],
    [-3, "00:00"],
    [Number.NaN, "00:00"],
  ])("%s -> %s", (input, expected) => expect(formatDuration(input)).toBe(expected));
});

describe("date labels (English)", () => {
  const dates = createDateFormatter();
  const now = new Date(2026, 11, 7, 15, 0);

  it("uses the 12-hour clock for message times", () => {
    expect(dates.messageTime(new Date(2026, 11, 7, 9, 5).toISOString())).toBe("9:05 AM");
    expect(dates.messageTime(new Date(2026, 11, 7, 15, 30).toISOString())).toBe("3:30 PM");
    expect(dates.messageTime(new Date(2026, 11, 7, 0, 0).toISOString())).toBe("12:00 AM");
    expect(dates.messageTime(new Date(2026, 11, 7, 12, 0).toISOString())).toBe("12:00 PM");
    expect(dates.messageTime("garbage")).toBe("");
  });

  it("labels today and yesterday", () => {
    expect(dates.dayLabel(new Date().toISOString())).toBe("Today");
    const y = new Date();
    y.setDate(y.getDate() - 1);
    expect(dates.dayLabel(y.toISOString())).toBe("Yesterday");
  });

  it("omits the year for dates in the current year", () => {
    expect(dates.dayLabel(new Date(2026, 2, 4).toISOString(), now)).toBe("Wednesday, 4 March");
    expect(dates.dayLabel(new Date(2024, 2, 4).toISOString(), now)).toBe("4 March 2024");
  });

  it("formats list times", () => {
    expect(dates.listTime(null, now)).toBe("");
    expect(dates.listTime(new Date(2026, 11, 7, 21, 5).toISOString(), now)).toBe("9:05 PM");
    expect(dates.listTime(new Date(2026, 5, 1).toISOString(), now)).toBe("1 Jun");
    expect(dates.listTime("garbage", now)).toBe("");
  });

  it("detects day boundaries", () => {
    expect(isDifferentDay(new Date(2026, 0, 1, 23, 59).toISOString(), new Date(2026, 0, 2, 0, 1).toISOString())).toBe(true);
    expect(isDifferentDay(new Date(2026, 0, 1, 1).toISOString(), new Date(2026, 0, 1, 23).toISOString())).toBe(false);
  });
});

describe("date labels (Arabic)", () => {
  const dates = createDateFormatter({ locale: ar, ...arStrings.date });
  const now = new Date(2026, 11, 7, 15, 0);

  it("uses the 12-hour clock with Arabic AM/PM markers", () => {
    expect(dates.messageTime(new Date(2026, 11, 7, 9, 5).toISOString())).toBe("9:05 ص");
    expect(dates.messageTime(new Date(2026, 11, 7, 15, 30).toISOString())).toBe("3:30 م");
  });

  it("translates day labels", () => {
    expect(dates.dayLabel(new Date().toISOString())).toBe("اليوم");
    expect(dates.dayLabel(new Date(2026, 2, 4).toISOString(), now)).toBe("الأربعاء، 4 مارس");
  });
});
