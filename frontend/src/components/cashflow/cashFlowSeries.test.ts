import { describe, expect, it } from "vitest";
import { computeYearTicks, monthKey, toChartPoints } from "@/components/cashflow/cashFlowSeries";
import type { CashFlowResponse } from "@/types";

function response(points: Array<[number, number, string, string]>): CashFlowResponse {
  return {
    start_date: null,
    end_date: null,
    points: points.map(([year, month, income, expense]) => ({
      year,
      month,
      income,
      expense,
      net: String(Number(income) - Number(expense)),
    })),
    total_income: "0",
    total_expense: "0",
    total_net: "0",
  };
}

describe("monthKey", () => {
  it("pads the month so keys sort chronologically", () => {
    // The category axis and computeYearTicks both compare these as plain
    // strings, which only works at a fixed width.
    expect(monthKey(2026, 9)).toBe("2026-09-01");
    expect(monthKey(2026, 9) < monthKey(2026, 10)).toBe(true);
    expect(monthKey(2025, 12) < monthKey(2026, 1)).toBe(true);
  });
});

describe("toChartPoints", () => {
  it("turns the API's decimal strings into numbers the charts can plot", () => {
    const [point] = toChartPoints(response([[2026, 10, "1500.50", "900.25"]]));
    expect(point).toEqual({ key: "2026-10-01", income: 1500.5, expense: 900.25, net: 600.25 });
  });

  it("gives both charts the identical series, in the backend's order", () => {
    // The bars and the trend lines must never disagree about a month —
    // that's the reason this mapping is shared rather than written twice.
    const data = response([
      [2026, 10, "10", "5"],
      [2026, 11, "20", "25"],
      [2026, 12, "30", "15"],
    ]);
    expect(toChartPoints(data).map((p) => p.key)).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
  });

  it("returns nothing while the request is still in flight", () => {
    expect(toChartPoints(undefined)).toEqual([]);
  });
});

describe("computeYearTicks", () => {
  it("adds no ticks inside a single calendar year", () => {
    const keys = toChartPoints(
      response([
        [2026, 10, "0", "0"],
        [2026, 11, "0", "0"],
      ])
    ).map((p) => p.key);
    expect(computeYearTicks(keys)).toEqual([]);
  });

  it("marks each January the series actually crosses", () => {
    const keys = toChartPoints(
      response([
        [2025, 11, "0", "0"],
        [2025, 12, "0", "0"],
        [2026, 1, "0", "0"],
        [2026, 12, "0", "0"],
        [2027, 1, "0", "0"],
      ])
    ).map((p) => p.key);
    expect(computeYearTicks(keys)).toEqual(["2026-01-01", "2027-01-01"]);
  });

  it("skips a year boundary the series has no point for", () => {
    // A tick recharts can't place on the category axis would be dropped
    // silently; not asking for it keeps the axis honest.
    expect(computeYearTicks(["2025-11-01", "2026-02-01"])).toEqual([]);
  });

  it("needs at least two points to place anything", () => {
    expect(computeYearTicks([])).toEqual([]);
    expect(computeYearTicks(["2026-01-01"])).toEqual([]);
  });
});
