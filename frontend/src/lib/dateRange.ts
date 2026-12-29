/** Shared by CashFlowPage and ReportsPage over their respective
 * date-ranged endpoints. Each page lists the presets that make sense for
 * it: the month-scoped "3m"/"6m" are both offered on the cash flow page,
 * whose chart is bucketed by month, while Reports offers only "6m". */
export type RangePreset = "all" | "3m" | "6m" | "this_year" | "5y" | "custom";

export interface CustomYearRange {
  fromYear: number;
  toYear: number;
}

/** The last `months` calendar months, the current one included, starting on
 * the 1st of the earliest.
 *
 * Snapping to the 1st is what makes "3 months" draw exactly three bars:
 * the backend walks whole months from the start date's month through the
 * end date's (see services/cash_flow_service.py), so a start in the middle
 * of a month would add a fourth, stub-looking bucket at the front.
 *
 * Dates are built from local calendar parts rather than toISOString() —
 * see isoFromParts below for why. Here it matters twice over: a UTC shift
 * would drag the start onto the last day of the *previous* month and bring
 * that whole extra bucket back. */
function lastMonthsRange(months: number): { startDate: string; endDate: string } {
  const today = new Date();
  // A negative month index rolls the year back on its own.
  const start = new Date(today.getFullYear(), today.getMonth() - (months - 1), 1);
  return {
    startDate: isoFromParts(start.getFullYear(), start.getMonth() + 1, 1),
    endDate: todayIso(),
  };
}

export function computeRange(
  preset: RangePreset,
  custom?: CustomYearRange
): { startDate?: string; endDate?: string } {
  const today = new Date();
  switch (preset) {
    case "all":
      return {};
    case "3m":
      return lastMonthsRange(3);
    case "6m":
      return lastMonthsRange(6);
    case "this_year":
      return { startDate: `${today.getFullYear()}-01-01`, endDate: todayIso() };
    case "5y": {
      // Same 1st-of-the-month snap, and the same local-parts formatting, as
      // lastMonthsRange above.
      const start = new Date(today.getFullYear() - 5, today.getMonth(), 1);
      return {
        startDate: isoFromParts(start.getFullYear(), start.getMonth() + 1, 1),
        endDate: todayIso(),
      };
    }
    case "custom": {
      if (!custom) return {};
      return { startDate: `${custom.fromYear}-01-01`, endDate: `${custom.toYear}-12-31` };
    }
  }
}

/** A day-level span inside one list of transactions — both ends inclusive,
 * both null while nothing is picked. Separate from RangePreset above: that
 * one answers "which years", this one "which days". */
export interface DayRange {
  startDate: string | null;
  endDate: string | null;
}

export const EMPTY_DAY_RANGE: DayRange = { startDate: null, endDate: null };

/** Builds a yyyy-mm-dd string out of calendar parts. Deliberately not via
 * Date.toISOString() (as isoDate() above does) — that converts to UTC
 * first, so a date picked in a positive-offset timezone would come back
 * shifted one day earlier. Here the parts are already the local ones the
 * user clicked, so they're formatted as-is. */
export function isoFromParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** How many days a month has; `month` is 1-12. Day 0 of the following
 * month is the last day of this one, which gets February's leap years
 * right without a special case. */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Today in the user's own timezone — see isoFromParts for why this isn't
 * toISOString(). */
export function todayIso(): string {
  const now = new Date();
  return isoFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The whole of one month as a range, behind the calendar's "whole month"
 * shortcut. */
export function monthDayRange(year: number, month: number): DayRange {
  return {
    startDate: isoFromParts(year, month, 1),
    endDate: isoFromParts(year, month, daysInMonth(year, month)),
  };
}

/** Weekday the calendar grid starts on: Monday for ru, Sunday for en,
 * matching what each locale's own calendars do. Returned as a JS day index
 * (0 = Sunday) so it can be subtracted from Date.getDay() directly. */
export function firstWeekdayOfLocale(language: string): number {
  return language === "ru" ? 1 : 0;
}

/** The year and month a yyyy-mm-dd date falls in. Lets the month/year
 * selectors follow a range picked in the calendar, so the page header
 * keeps describing the period actually on screen. */
export function monthOfIso(iso: string): { year: number; month: number } {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) };
}

/** Whether a range is complete enough to filter by. A half-picked range
 * (start chosen, end not yet) must not reach the API — see
 * backend/app/services/period.py, which rejects one end on its own. */
export function isCompleteDayRange(range: DayRange): boolean {
  return range.startDate !== null && range.endDate !== null;
}
