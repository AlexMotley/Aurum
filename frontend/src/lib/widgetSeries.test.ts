import { describe, expect, it } from "vitest";
import { hasMixedMetrics, mergeSeries, seriesColors } from "@/lib/widgetSeries";

const income = { transaction_type: "income" as const };
const expense = { transaction_type: "expense" as const };

describe("seriesColors", () => {
  it("paints a lone income green and a lone expense red", () => {
    expect(seriesColors([expense, income])).toEqual(["var(--danger)", "var(--success)"]);
  });

  it("gives repeated types distinct palette colors", () => {
    const colors = seriesColors([expense, expense, income]);
    expect(new Set(colors).size).toBe(3);
    expect(colors[2]).toBe("var(--success)");
    expect(colors).not.toContain("var(--danger)");
  });

  it("keeps five lines apart", () => {
    expect(new Set(seriesColors(Array(5).fill(expense))).size).toBe(5);
  });
});

describe("mergeSeries", () => {
  const point = (label: string, value: string) => ({ label, value, color: null });

  it("puts every series on one row per date", () => {
    expect(
      mergeSeries([
        { points: [point("2026-01-01", "1.50"), point("2026-01-02", "0")] },
        { points: [point("2026-01-01", "7"), point("2026-01-02", "8")] },
      ])
    ).toEqual([
      { date: "2026-01-01", s0: 1.5, s1: 7 },
      { date: "2026-01-02", s0: 0, s1: 8 },
    ]);
  });

  it("is empty when no series has points", () => {
    expect(mergeSeries([{ points: [] }, { points: [] }])).toEqual([]);
  });
});

describe("hasMixedMetrics", () => {
  it("is true only when money and counts meet", () => {
    expect(hasMixedMetrics([{ metric: "sum" }, { metric: "sum" }])).toBe(false);
    expect(hasMixedMetrics([{ metric: "sum" }, { metric: "count" }])).toBe(true);
  });
});
