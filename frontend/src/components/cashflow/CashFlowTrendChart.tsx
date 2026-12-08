import { Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useTranslation } from "@/lib/i18n";
import {
  CashFlowTooltip,
  computeYearTicks,
  formatMonthLabel,
  toChartPoints,
  type ChartPoint,
} from "@/components/cashflow/cashFlowSeries";
import type { CashFlowResponse } from "@/types";

interface CashFlowTrendChartProps {
  cashFlow: CashFlowResponse | undefined;
  isLoading: boolean;
}

/** Income and expense as two lines over the same months the bar chart
 * above covers.
 *
 * Same series, different question: the bars compare the two within one
 * month, these lines show where each is heading across months and, above
 * all, where they cross — a month where the red line rises over the green
 * one is a month that ate into savings.
 *
 * Both lines share one Y scale on purpose. They are the same unit (money),
 * so giving each its own axis would scale them independently and put the
 * crossings wherever the scaling happened to land, which is the one thing
 * this chart exists to show. Fed the same points the bars use (see
 * cashFlowSeries.tsx), from the same request — no second fetch. */
export function CashFlowTrendChart({ cashFlow, isLoading }: CashFlowTrendChartProps) {
  const { t } = useTranslation();
  const incomeLabel = t("cashFlow.income");
  const expenseLabel = t("cashFlow.expense");
  const netLabel = t("cashFlow.net");

  const chartData: ChartPoint[] = toChartPoints(cashFlow);
  const yearTicks = computeYearTicks(chartData.map((point) => point.key));
  // A line between two points is invisible when there is only one, and dots
  // on sixty months of history are noise. Show them only while the series
  // is short enough for each month to be its own landmark.
  const dots = chartData.length <= 12 ? { r: 2.5, strokeWidth: 0 } : false;

  return (
    <Card>
      <CardHeader className="items-start">
        <CardTitle>{t("cashFlow.trendTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-56 w-full sm:h-64">
          {isLoading || !cashFlow || chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-text-muted">
              {isLoading ? t("common.loading") : t("cashFlow.noData")}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
                {/* Hidden, like every other chart here: amounts are read off
                    the tooltip, and the axis would cost a third of the width
                    on a phone. One shared axis for both lines. */}
                <YAxis hide domain={["auto", "auto"]} />
                {yearTicks.length > 0 && (
                  <XAxis
                    dataKey="key"
                    type="category"
                    ticks={yearTicks}
                    tickFormatter={(value: string) => value.slice(0, 4)}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    interval="preserveStartEnd"
                  />
                )}
                <Tooltip
                  content={
                    <CashFlowTooltip incomeLabel={incomeLabel} expenseLabel={expenseLabel} netLabel={netLabel} />
                  }
                  cursor={{ stroke: "var(--gridline)", strokeWidth: 1 }}
                />
                <Legend
                  verticalAlign="top"
                  height={24}
                  formatter={(value) => (value === "income" ? incomeLabel : expenseLabel)}
                  wrapperStyle={{ fontSize: 12, color: "var(--text-muted)" }}
                />
                <Line
                  type="monotone"
                  dataKey="income"
                  stroke="var(--success)"
                  strokeWidth={2}
                  dot={dots}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="expense"
                  stroke="var(--danger)"
                  strokeWidth={2}
                  dot={dots}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        {chartData.length > 1 && (
          <div className="mt-2 flex justify-between text-xs text-text-muted">
            <span>{formatMonthLabel(chartData[0].key)}</span>
            <span>{formatMonthLabel(chartData[chartData.length - 1].key)}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
