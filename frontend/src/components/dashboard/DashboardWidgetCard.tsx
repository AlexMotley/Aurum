import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { LineWidgetChart } from "@/components/dashboard/LineWidgetChart";
import { useTranslation } from "@/lib/i18n";
import { formatMetricValue } from "@/lib/widgetSeries";
import type { DashboardWidget, WidgetMetric } from "@/types";

// The dataviz skill's validated 8-color categorical palette (index.css) —
// category/account points already carry their own color from the backend,
// this only kicks in for tag points (Tag has no color of its own) and the
// "by type" breakdown's few series.
const FALLBACK_PALETTE = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
  "var(--series-7)",
  "var(--series-8)",
];

function pointColor(color: string | null, index: number): string {
  return color ?? FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
}

interface ChartPoint {
  label: string;
  value: number;
  color: string;
}

function WidgetTooltip({
  active,
  payload,
  metric,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  metric: WidgetMetric;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm shadow-md">
      <p className="font-medium text-text-primary">{point.label}</p>
      <p className="text-text-secondary">{formatMetricValue(point.value, metric)}</p>
    </div>
  );
}

interface DashboardWidgetCardProps {
  widget: DashboardWidget;
  onEdit: (widget: DashboardWidget) => void;
  onDelete: (widget: DashboardWidget) => void;
}

/** Legend's default per-series label would just read "value" (the recharts
 * dataKey) for Bar, which has exactly one series — not useful, so it's
 * overridden to the widget's metric name instead. Pie doesn't hit this path:
 * its Legend already lists each slice's own label via nameKey. Line names its
 * own series, see LineWidgetChart. */
function seriesLegendFormatter(metric: WidgetMetric, t: ReturnType<typeof useTranslation>["t"]) {
  return () => t(metric === "sum" ? "dashboard.widgets.metric.sum" : "dashboard.widgets.metric.count");
}

export function DashboardWidgetCard({ widget, onEdit, onDelete }: DashboardWidgetCardProps) {
  const { t } = useTranslation();
  // Pie and bar draw exactly one series; a line widget hands all of its
  // series to LineWidgetChart below.
  const { metric, points } = widget.series[0];
  const hasData = widget.series.some((series) => series.points.length > 0);
  const chartData: ChartPoint[] = points.map((point, index) => ({
    label: point.label,
    value: Number(point.value),
    color: pointColor(point.color, index),
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{widget.title}</CardTitle>
        <span className="flex shrink-0 gap-1">
          <button
            type="button"
            aria-label={t("dashboard.widgets.editLabel")}
            onClick={() => onEdit(widget)}
            className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            aria-label={t("dashboard.widgets.removeLabel")}
            onClick={() => onDelete(widget)}
            className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-danger"
          >
            <Trash2 size={15} />
          </button>
        </span>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <p className="py-10 text-center text-sm text-text-muted">{t("dashboard.widgets.noData")}</p>
        ) : (
          <div className="h-64 w-full">
            {widget.type === "line" ? (
              <LineWidgetChart widget={widget} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {widget.type === "pie" ? (
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="label"
                      innerRadius="55%"
                      outerRadius="100%"
                      paddingAngle={2}
                      stroke="var(--surface-1)"
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      {chartData.map((point, index) => (
                        <Cell key={index} fill={point.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<WidgetTooltip metric={metric} />} />
                    <Legend
                      verticalAlign="bottom"
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{ fontSize: 11, color: "var(--text-muted)" }}
                    />
                  </PieChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      angle={-20}
                      textAnchor="end"
                      height={48}
                    />
                    <Tooltip content={<WidgetTooltip metric={metric} />} cursor={{ fill: "var(--surface-2)" }} />
                    <Legend
                      verticalAlign="top"
                      height={24}
                      formatter={seriesLegendFormatter(metric, t)}
                      wrapperStyle={{ fontSize: 11, color: "var(--text-muted)" }}
                    />
                    <Bar dataKey="value" fill="var(--series-1)" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                      {chartData.map((point, index) => (
                        <Cell key={index} fill={point.color} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
