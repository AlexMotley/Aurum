import { useMemo, useState } from "react";
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowDown, ArrowUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { RangeSelector } from "@/components/layout/RangeSelector";
import { formatCurrency, formatSignedCurrency, getIntlLocale } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { centeredMovingAverage, trendWindowDays } from "@/lib/trendLine";
import { cn } from "@/lib/utils";
import type { NetWorthRange, NetWorthSummary } from "@/types";

interface NetWorthChartProps {
  summary: NetWorthSummary | undefined;
  isLoading: boolean;
  range: NetWorthRange;
  onRangeChange: (range: NetWorthRange) => void;
}

function formatAxisDate(iso: string): string {
  return new Intl.DateTimeFormat(getIntlLocale(), { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(`${iso}T00:00:00`)
  );
}

/** Jan-1 of every year strictly inside the range, so a multi-year chart gets
 * a year landmark on its axis instead of just two endpoint dates — lets you
 * place "5 years ago" without hovering pixel-by-pixel. Single-year ranges
 * return an empty array and the axis stays hidden, unchanged from before. */
function computeYearTicks(dates: string[]): string[] {
  if (dates.length < 2) return [];
  const start = dates[0];
  const end = dates[dates.length - 1];
  const startYear = Number(start.slice(0, 4));
  const endYear = Number(end.slice(0, 4));
  if (startYear === endYear) return [];

  const ticks: string[] = [];
  for (let year = startYear + 1; year <= endYear; year++) {
    const jan1 = `${year}-01-01`;
    if (jan1 >= start && jan1 <= end) ticks.push(jan1);
  }
  return ticks;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { date: string; value: number } }> }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm shadow-md">
      <p className="text-text-muted">{formatAxisDate(point.date)}</p>
      <p className="font-medium text-text-primary">{formatCurrency(point.value)}</p>
    </div>
  );
}

export function NetWorthChart({ summary, isLoading, range, onRangeChange }: NetWorthChartProps) {
  const { t } = useTranslation();
  const isPositive = summary ? Number(summary.change_amount) >= 0 : true;
  const areaColor = isPositive ? "var(--success)" : "var(--danger)";
  // On by default: the smoothed curve is how the chart's shape is meant to
  // be read, and the raw daily line stays underneath it either way.
  const [showTrend, setShowTrend] = useState(true);
  // Derived from how many points are actually plotted, not from the range
  // label: "all" grows as history accumulates (see trendWindowDays).
  const windowDays = trendWindowDays(summary?.series.length ?? 0);

  // The smoothing runs over the whole series on every range change, so it
  // is memoised on the two things it depends on. summary.series keeps its
  // identity between renders (it comes straight from the query cache), so
  // this really does recompute only when the data or the window changes.
  const chartData = useMemo(() => {
    const points = summary?.series ?? [];
    const values = points.map((point) => Number(point.value));
    const trend = centeredMovingAverage(values, windowDays);
    return points.map((point, index) => ({ date: point.date, value: values[index], trend: trend[index] }));
  }, [summary?.series, windowDays]);
  const yearTicks = computeYearTicks(chartData.map((point) => point.date));

  return (
    <Card>
      <CardHeader className="items-start">
        <div>
          <CardTitle>{t("nav.netWorth")}</CardTitle>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary sm:text-[28px]">
            {isLoading ? "…" : formatCurrency(summary?.current ?? 0)}
          </p>
          {summary && (
            <p
              className="mt-1 flex items-center gap-1 text-sm font-medium"
              style={{ color: areaColor }}
            >
              {isPositive ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
              {formatSignedCurrency(summary.change_amount)}
              {summary.change_percent !== null && ` (${isPositive ? "+" : ""}${summary.change_percent.toFixed(1)}%)`}
              <span className="font-normal text-text-muted">{t("netWorth.periodSuffix")}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowTrend((previous) => !previous)}
            aria-pressed={showTrend}
            // The title spells out what the dashed line actually is — the
            // window changes with the range, and a curve whose smoothing is
            // invisible invites being read as data.
            title={t("netWorth.trendHint", { days: windowDays })}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium transition-colors",
              showTrend ? "bg-surface-2 text-text-primary" : "bg-surface-1 text-text-muted hover:text-text-primary"
            )}
          >
            <Activity size={13} />
            {t("netWorth.trendToggle")}
          </button>
          <RangeSelector value={range} onChange={onRangeChange} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-56 w-full sm:h-64">
          {isLoading || chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-text-muted">
              {isLoading ? t("common.loading") : t("netWorth.noChartData")}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {/* ComposedChart, not AreaChart: recharts only accepts a
                  <Line> alongside an <Area> in a composed one. Everything
                  else about the area is unchanged. */}
              <ComposedChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="netWorthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={areaColor} stopOpacity={0.18} />
                    <stop offset="100%" stopColor={areaColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <YAxis hide domain={["auto", "auto"]} />
                {yearTicks.length > 0 && (
                  <XAxis
                    dataKey="date"
                    type="category"
                    ticks={yearTicks}
                    tickFormatter={(value: string) => value.slice(0, 4)}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    interval="preserveStartEnd"
                  />
                )}
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--gridline)", strokeWidth: 1 }} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={areaColor}
                  strokeWidth={2}
                  fill="url(#netWorthFill)"
                  isAnimationActive={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
                {/* Drawn after the area so it sits on top, and in muted grey
                    rather than a third status colour — the area is already
                    green or red for the period's direction. Dashed so it
                    never passes for recorded data. */}
                {showTrend && (
                  <Line
                    type="monotone"
                    dataKey="trend"
                    stroke="var(--text-muted)"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
        {chartData.length > 1 && (
          <div className="mt-2 flex justify-between text-xs text-text-muted">
            <span>{formatAxisDate(chartData[0].date)}</span>
            <span>{formatAxisDate(chartData[chartData.length - 1].date)}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
