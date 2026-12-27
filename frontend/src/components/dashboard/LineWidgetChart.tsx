import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import { categoryPath } from "@/lib/categoryLabels";
import { getIntlLocale } from "@/lib/format";
import { useTranslation, type TranslationKey } from "@/lib/i18n";
import {
  formatMetricValue,
  hasMixedMetrics,
  mergeSeries,
  seriesColors,
  seriesKey,
  type SeriesRow,
} from "@/lib/widgetSeries";
import type { DashboardWidget, WidgetGranularity, WidgetSeriesInput } from "@/types";

/** A line widget's point label is the raw bucket date the backend returns
 * (ISO, e.g. "2026-09-01") — formatted here per the widget's own granularity
 * rather than on the backend, same split as every other date/money value in
 * the app (formatCurrency, formatTransactionDate, ...). */
function formatLineLabel(label: string, granularity: WidgetGranularity | null): string {
  const date = new Date(`${label}T00:00:00`);
  if (granularity === "month") {
    return new Intl.DateTimeFormat(getIntlLocale(), { month: "short", year: "numeric" }).format(date);
  }
  return new Intl.DateTimeFormat(getIntlLocale(), { month: "short", day: "numeric" }).format(date);
}

function formatAxisTick(value: number): string {
  return new Intl.NumberFormat(getIntlLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/** Names a series after its own settings. Derived rather than typed in by
 * the user, so it can't go stale: if a filter's category or account is
 * deleted, the name stops mentioning it at the same moment the line does. */
function useSeriesName() {
  const { t } = useTranslation();
  const { data: accounts } = useAccounts(true);
  const { data: categories } = useCategories();

  return (series: WidgetSeriesInput): string => {
    const category = categories?.find((item) => item.id === series.category_id);
    const account = accounts?.find((item) => item.id === series.account_id);
    // A category already implies income or expense.
    const subject = category
      ? categoryPath(category, categories)
      : t(`transactions.${series.transaction_type ?? "expense"}` as TranslationKey);
    const details = [account?.name, series.metric === "count" ? t("dashboard.widgets.series.countShort") : null];
    const suffix = details.filter(Boolean).join(", ");
    return suffix ? `${subject} (${suffix})` : subject;
  };
}

interface LineTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SeriesRow }>;
  granularity: WidgetGranularity | null;
  lines: Array<{ key: string; name: string; color: string; metric: WidgetSeriesInput["metric"] }>;
}

function LineTooltip({ active, payload, granularity, lines }: LineTooltipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="max-w-64 rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm shadow-md">
      <p className="font-medium text-text-primary">{formatLineLabel(row.date, granularity)}</p>
      {lines.map((line) => (
        <p key={line.key} className="flex items-center gap-2 text-text-secondary">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: line.color }} />
          <span className="min-w-0 flex-1 truncate">{line.name}</span>
          <span className="shrink-0 tabular-nums">{formatMetricValue(Number(row[line.key] ?? 0), line.metric)}</span>
        </p>
      ))}
    </div>
  );
}

/** Every series of a line widget over one shared time axis. */
export function LineWidgetChart({ widget }: { widget: DashboardWidget }) {
  const nameOf = useSeriesName();
  const colors = seriesColors(widget.series);
  const lines = widget.series.map((series, index) => ({
    key: seriesKey(index),
    name: nameOf(series),
    color: colors[index],
    metric: series.metric,
  }));
  const data = mergeSeries(widget.series);
  // One scale per unit, never one per line: two amounts drawn to different
  // scales would look equal when they aren't. The scales are only printed
  // when there are two of them, otherwise the tooltip is enough, as on the
  // app's other charts.
  const isMixed = hasMixedMetrics(widget.series);
  const metrics = [...new Set(widget.series.map((series) => series.metric))];

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
        {isMixed && <CartesianGrid vertical={false} stroke="var(--gridline)" yAxisId="sum" />}
        <XAxis
          dataKey="date"
          tickFormatter={(date: string) => formatLineLabel(date, widget.granularity)}
          tick={{ fill: "var(--text-muted)", fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          minTickGap={16}
        />
        {metrics.map((metric) => (
          <YAxis
            key={metric}
            yAxisId={metric}
            orientation={metric === "count" ? "right" : "left"}
            hide={!isMixed}
            width="auto"
            allowDecimals={metric === "sum"}
            tickFormatter={formatAxisTick}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
        ))}
        <Tooltip content={<LineTooltip granularity={widget.granularity} lines={lines} />} />
        <Legend
          verticalAlign="top"
          iconType="circle"
          iconSize={8}
          // Series order, not recharts' default alphabetical one.
          itemSorter={null}
          wrapperStyle={{ fontSize: 11, color: "var(--text-muted)", paddingBottom: 8 }}
        />
        {lines.map((line) => (
          <Line
            key={line.key}
            yAxisId={line.metric}
            type="monotone"
            dataKey={line.key}
            name={line.name}
            stroke={line.color}
            strokeWidth={2}
            // A single point has no line to draw, only a dot can show it.
            dot={data.length === 1}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
