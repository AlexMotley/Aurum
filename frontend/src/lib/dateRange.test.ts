import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeRange,
  daysInMonth,
  firstWeekdayOfLocale,
  isCompleteDayRange,
  isoFromParts,
  monthDayRange,
  monthOfIso,
  todayIso,
} from "@/lib/dateRange";

describe("isoFromParts", () => {
  it("zero-pads single-digit months and days", () => {
    expect(isoFromParts(2026, 1, 5)).toBe("2026-01-05");
  });

  it("keeps the calendar day the user picked, whatever the timezone", () => {
    // The point of the helper: toISOString() would shift this to the 31st
    // for anyone east of UTC, silently filtering on the wrong day.
    expect(isoFromParts(2026, 1, 1)).toBe("2026-01-01");
  });

  it("produces strings that sort chronologically", () => {
    // The calendar's "is this day inside the span" test compares the ISO
    // strings directly, which only holds while the format is fixed-width.
    expect(isoFromParts(2026, 1, 9) < isoFromParts(2026, 1, 10)).toBe(true);
    expect(isoFromParts(2025, 12, 31) < isoFromParts(2026, 1, 1)).toBe(true);
  });
});

describe("daysInMonth", () => {
  it("handles leap and common Februaries", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
  });

  it("handles 30- and 31-day months", () => {
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
});

describe("monthDayRange", () => {
  it("spans the whole month, last day included", () => {
    expect(monthDayRange(2024, 2)).toEqual({ startDate: "2024-02-01", endDate: "2024-02-29" });
    expect(monthDayRange(2026, 11)).toEqual({ startDate: "2026-11-01", endDate: "2026-11-30" });
  });
});

describe("todayIso", () => {
  it("returns the local calendar day, not the UTC one", () => {
    // sv-SE formats as yyyy-mm-dd, so this is today's local date without
    // going through toISOString().
    expect(todayIso()).toBe(new Date().toLocaleDateString("sv-SE"));
  });
});

describe("firstWeekdayOfLocale", () => {
  it("starts the week where each locale expects it", () => {
    expect(firstWeekdayOfLocale("ru")).toBe(1);
    expect(firstWeekdayOfLocale("en")).toBe(0);
  });
});

describe("monthOfIso", () => {
  it("reads the month the period selectors should jump to", () => {
    expect(monthOfIso("2026-12-25")).toEqual({ year: 2026, month: 12 });
    expect(monthOfIso("2027-01-05")).toEqual({ year: 2027, month: 1 });
  });
});

describe("isCompleteDayRange", () => {
  it("accepts only a range with both ends", () => {
    expect(isCompleteDayRange({ startDate: "2026-11-01", endDate: "2026-11-05" })).toBe(true);
    // Half a range must never reach the API — the backend rejects it with
    // a 400 (see backend/app/services/period.py).
    expect(isCompleteDayRange({ startDate: "2026-11-01", endDate: null })).toBe(false);
    expect(isCompleteDayRange({ startDate: null, endDate: "2026-11-05" })).toBe(false);
    expect(isCompleteDayRange({ startDate: null, endDate: null })).toBe(false);
  });
});

describe("computeRange", () => {
  // Every case below pins "now", because the presets are relative to it.
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** How many monthly buckets the cash flow chart will draw for a range —
   * the backend walks whole months from the start's month through the
   * end's, both included (see services/cash_flow_service.py). */
  function monthsSpanned(startDate: string, endDate: string): number {
    const start = monthOfIso(startDate);
    const end = monthOfIso(endDate);
    return (end.year - start.year) * 12 + (end.month - start.month) + 1;
  }

  it("leaves the range open for all time", () => {
    expect(computeRange("all")).toEqual({});
  });

  it("draws exactly three buckets for 3 months, current month included", () => {
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));
    const range = computeRange("3m");
    expect(range).toEqual({ startDate: "2026-10-01", endDate: "2026-12-08" });
    expect(monthsSpanned(range.startDate!, range.endDate!)).toBe(3);
  });

  it("draws exactly six buckets for 6 months", () => {
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));
    const range = computeRange("6m");
    expect(range).toEqual({ startDate: "2026-07-01", endDate: "2026-12-08" });
    expect(monthsSpanned(range.startDate!, range.endDate!)).toBe(6);
  });

  it("rolls the year back when the window reaches past January", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
    expect(computeRange("3m").startDate).toBe("2025-11-01");
    expect(computeRange("6m").startDate).toBe("2025-08-01");
    expect(monthsSpanned(computeRange("6m").startDate!, computeRange("6m").endDate!)).toBe(6);
  });

  it("counts the month buckets right on a 31st, when there is no 31st three months back", () => {
    // Naive date arithmetic ("today minus three months") overflows here:
    // 31 Nov doesn't exist and rolls into December. Snapping to the 1st
    // sidesteps it entirely.
    vi.setSystemTime(new Date(2026, 11, 31, 12, 0, 0));
    const range = computeRange("3m");
    expect(range.startDate).toBe("2026-10-01");
    expect(monthsSpanned(range.startDate!, range.endDate!)).toBe(3);
  });

  it("starts every month-snapped preset on the 1st", () => {
    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));
    for (const preset of ["3m", "6m", "5y"] as const) {
      // A start mid-month would add a stub bucket in front of the first
      // whole one.
      expect(computeRange(preset).startDate!.endsWith("-01")).toBe(true);
    }
  });

  it("ends on the local calendar day, not the UTC one", () => {
    // Just after local midnight: built via toISOString(), every endDate
    // here would still read as the previous day for anyone east of UTC,
    // hiding today's transactions. Vacuous when the test runner itself is
    // on UTC, which is why the suite is also run under a shifted TZ.
    vi.setSystemTime(new Date(2026, 11, 8, 0, 30, 0));
    expect(computeRange("this_year")).toEqual({ startDate: "2026-01-01", endDate: "2026-12-08" });
    expect(computeRange("3m").endDate).toBe("2026-12-08");
    expect(computeRange("5y")).toEqual({ startDate: "2021-12-01", endDate: "2026-12-08" });
  });

  it("spans whole calendar years for a custom year range", () => {
    expect(computeRange("custom", { fromYear: 2023, toYear: 2025 })).toEqual({
      startDate: "2023-01-01",
      endDate: "2025-12-31",
    });
  });
});
