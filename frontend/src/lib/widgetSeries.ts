import { formatCurrency } from "@/lib/format";
import type { TransactionType, WidgetMetric, WidgetSeries, WidgetSeriesInput } from "@/types";

/** Colors handed out by position when a series' type doesn't pick one. The
 * palette's greens and reds are left out: they are reserved for a lone
 * income/expense line below, and two greens on one chart would read as
 * related. Long enough for the backend's series limit (Diagram.max_series). */
const SERIES_PALETTE = ["var(--series-1)", "var(--series-2)", "var(--series-4)", "var(--series-5)", "var(--series-7)"];

const TYPE_COLORS: Partial<Record<TransactionType, string>> = {
  income: "var(--success)",
  expense: "var(--danger)",
};

/** One color per series. On a chart that has exactly one income line it is
 * green, and a lone expense line is red, as everywhere else in the app.
 * Where a type repeats (two expense categories side by side) the color can't
 * mean the type any more, so those lines take the palette. */
export function seriesColors(series: Array<Pick<WidgetSeriesInput, "transaction_type">>): string[] {
  return series.map(({ transaction_type: type }, index) => {
    const isOnlyOne = series.filter((other) => other.transaction_type === type).length === 1;
    const typeColor = type ? TYPE_COLORS[type] : undefined;
    return (isOnlyOne && typeColor) || SERIES_PALETTE[index % SERIES_PALETTE.length];
  });
}

/** A chart row: the bucket's ISO date plus one value per series, keyed by
 * {@link seriesKey}. */
export interface SeriesRow {
  date: string;
  [key: string]: number | string;
}

export const seriesKey = (index: number) => `s${index}`;

/** Turns the per-series point lists into the row-per-date shape recharts
 * wants. The backend gives every series the same buckets, but rows are
 * matched by date rather than by index so that stays its concern alone. */
export function mergeSeries(series: Array<Pick<WidgetSeries, "points">>): SeriesRow[] {
  const rows = new Map<string, SeriesRow>();
  series.forEach(({ points }, index) => {
    for (const point of points) {
      const row = rows.get(point.label) ?? { date: point.label };
      row[seriesKey(index)] = Number(point.value);
      rows.set(point.label, row);
    }
  });
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Money and transaction counts can't share a scale: next to thousands, a
 * count of 5 is a flat line at the bottom. */
export function hasMixedMetrics(series: Array<Pick<WidgetSeriesInput, "metric">>): boolean {
  return new Set(series.map(({ metric }) => metric)).size > 1;
}

export function formatMetricValue(value: number, metric: WidgetMetric): string {
  return metric === "sum" ? formatCurrency(value) : String(value);
}
