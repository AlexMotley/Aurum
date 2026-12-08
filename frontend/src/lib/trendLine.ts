/** Smoothing window, in days, for a series of `pointCount` daily points.
 *
 * Roughly a tenth of what is actually plotted, kept between a week and a
 * quarter. The ratio is what matters, and it has to be a ratio of the
 * *series*, not of the range's nominal length: "all" grows as history
 * accumulates, so a fixed width would mean something different every month.
 * Measured on 374 days of real history, a hardcoded 90-day window left 24%
 * of the chart inside its shrinking edges; a tenth brings that to 10%.
 *
 * Both ends of the clamp earn their place. A window near the series' own
 * length flattens the curve into a near-straight line, which is exactly
 * what this trend is not meant to be — a single straight fit over this data
 * reports a fall while the header reports growth, because the peak sits
 * early in the window. Below a week it just retraces the daily line.
 *
 * A window wider than the series needs no special case: the shrinking edges
 * below simply average everything there is. */
export function trendWindowDays(pointCount: number): number {
  return Math.min(90, Math.max(7, Math.round(pointCount / 10)));
}

/** Centered moving average over an evenly spaced series.
 *
 * trend[i] is the mean of the values from i-half to i+half, clipped to the
 * ends of the series. The net worth series is exactly one point per
 * calendar day (see backend's _daily_series), so a window counted in
 * points *is* a window counted in days — no time weighting needed.
 *
 * Centered, not trailing: a trailing window only starts climbing on the day
 * of a jump and keeps climbing for a whole window afterwards, so the curve
 * would claim growth while the data already sits flat on its new level. A
 * centered window turns the jump into a ramp straddling it instead, which
 * is what keeps one asset revaluation from dictating the whole shape.
 *
 * The window shrinks at both ends rather than leaving the curve short.
 * Starting `half` points in would leave a gap on the left and — far worse —
 * on the right, where a curve stopping short of today reads as a chart that
 * failed to load. The cost is that the final point is a one-sided mean of
 * the last half-window, so the right-hand tail is the least settled part
 * and shifts as new days arrive. That is inherent to smoothing: knowing
 * where "now" sits needs days that don't exist yet.
 *
 * An even `windowDays` spans one more point than asked (a window centered
 * on a point cannot be even); the one-day difference is immaterial at these
 * widths and keeps the table above readable.
 *
 * The mean deliberately smears a genuine step into a ramp. A running median
 * would preserve the step while still ignoring one-day spikes — same
 * windowing, different aggregate — if a real revaluation ever looks too
 * washed out here.
 *
 * Returns one value per input value, so the result lines up index-for-index
 * with the chart's data. O(n·w): ~164k additions at the widest the clamp
 * above allows (1825 days, 90-day window), which is cheaper than making it
 * clever. */
export function centeredMovingAverage(values: number[], windowDays: number): number[] {
  const half = Math.floor(Math.max(1, windowDays) / 2);
  return values.map((_, index) => {
    const from = Math.max(0, index - half);
    const to = Math.min(values.length - 1, index + half);
    let sum = 0;
    for (let i = from; i <= to; i++) sum += values[i];
    return sum / (to - from + 1);
  });
}
