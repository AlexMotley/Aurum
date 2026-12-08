import { describe, expect, it } from "vitest";
import { centeredMovingAverage, trendWindowDays } from "@/lib/trendLine";

describe("centeredMovingAverage", () => {
  it("turns a step into a ramp straddling it", () => {
    // The case the whole curve exists for: one asset revaluation lands as a
    // vertical jump and would otherwise dictate the chart's whole shape.
    // Window 5 -> half 2, so each point averages itself plus two neighbours
    // on each side, clipped at the ends.
    expect(centeredMovingAverage([10, 10, 10, 10, 20, 20, 20, 20], 5)).toEqual([
      10, 10, 12, 14, 16, 18, 20, 20,
    ]);
  });

  it("centres the ramp on the step instead of lagging behind it", () => {
    // The midpoint between the two levels has to be reached *at* the step
    // (between index 3 and 4), not a window later — that's the difference
    // from a trailing average.
    const trend = centeredMovingAverage([10, 10, 10, 10, 20, 20, 20, 20], 5);
    expect(trend[3]).toBeLessThan(15);
    expect(trend[4]).toBeGreaterThan(15);
  });

  it("shrinks the window at both ends rather than returning a shorter curve", () => {
    // A curve that stopped half a window short of today would read as a
    // chart that failed to load.
    const values = [1, 2, 3, 4, 5, 6, 7];
    const trend = centeredMovingAverage(values, 5);
    expect(trend).toHaveLength(values.length);
    expect(trend[0]).toBe((1 + 2 + 3) / 3);
    expect(trend[trend.length - 1]).toBe((5 + 6 + 7) / 3);
  });

  it("leaves a flat series untouched", () => {
    expect(centeredMovingAverage([5, 5, 5, 5, 5], 3)).toEqual([5, 5, 5, 5, 5]);
  });

  it("damps a one-day spike without erasing it", () => {
    // A mean, not a median: the spike is flattened but still visible, and
    // it bleeds into its neighbours.
    const trend = centeredMovingAverage([0, 0, 30, 0, 0], 3);
    expect(trend).toEqual([0, 10, 10, 10, 0]);
  });

  it("spans one extra point for an even window", () => {
    // A window centred on a point cannot be even; 4 behaves as 5.
    const values = [10, 10, 10, 10, 20, 20, 20, 20];
    expect(centeredMovingAverage(values, 4)).toEqual(centeredMovingAverage(values, 5));
  });

  it("smooths nothing for a degenerate window", () => {
    const values = [1, 9, 2, 8];
    expect(centeredMovingAverage(values, 1)).toEqual(values);
    expect(centeredMovingAverage(values, 0)).toEqual(values);
  });

  it("flattens to one average when the window outgrows the series", () => {
    // Happens on "all" while the history is shorter than 90 days.
    expect(centeredMovingAverage([1, 2, 3], 90)).toEqual([2, 2, 2]);
  });

  it("handles the empty and single-point series the chart starts from", () => {
    expect(centeredMovingAverage([], 30)).toEqual([]);
    expect(centeredMovingAverage([42], 30)).toEqual([42]);
  });

  it("keeps working through negative net worth", () => {
    // Net worth can go below zero; nothing here takes a log or a ratio.
    expect(centeredMovingAverage([-10, -10, 10, 10], 3)).toEqual([-10, -10 / 3, 10 / 3, 10]);
  });
});

describe("trendWindowDays", () => {
  it("scales with the length of the series actually plotted", () => {
    expect(trendWindowDays(30)).toBe(7); // "30 days" -> floor of the clamp
    expect(trendWindowDays(90)).toBe(9);
    expect(trendWindowDays(365)).toBe(37);
    expect(trendWindowDays(374)).toBe(37); // the history this was measured on
    expect(trendWindowDays(1825)).toBe(90); // "5 years" -> ceiling of the clamp
  });

  it("stays inside a week-to-a-quarter clamp whatever the input", () => {
    for (const points of [0, 1, 5, 30, 400, 5000, 100_000]) {
      const days = trendWindowDays(points);
      expect(days).toBeGreaterThanOrEqual(7);
      expect(days).toBeLessThanOrEqual(90);
    }
  });

  it("never smooths over more than a fifth of the series", () => {
    // Past that the curve degenerates into the straight line this trend
    // deliberately isn't. Only breaks below the clamp's floor, where the
    // series is too short to say anything anyway.
    for (const points of [90, 200, 374, 365, 1000, 1825]) {
      expect(trendWindowDays(points)).toBeLessThanOrEqual(points / 5);
    }
  });

  it("widens monotonically as history accumulates", () => {
    // The window must not jump around between renders as a day is added.
    let previous = 0;
    for (let points = 0; points <= 2000; points += 7) {
      const days = trendWindowDays(points);
      expect(days).toBeGreaterThanOrEqual(previous);
      previous = days;
    }
  });
});
