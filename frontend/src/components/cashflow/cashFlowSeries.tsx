import { formatCurrency, formatSignedCurrency, getIntlLocale } from "@/lib/format";
import type { CashFlowResponse } from "@/types";

/** One month of the cash flow series in the shape recharts wants: the month
 * as a sortable yyyy-mm-01 key for the category axis, and the amounts as
 * numbers rather than the API's decimal strings.
 *
 * Shared by both charts on the cash flow page — the monthly bars and the
 * income/expense trend lines — so the two read exactly the same series off
 * the same request and can never disagree about a month. */
export interface ChartPoint {
  key: string;
  income: number;
  expense: number;
  net: number;
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function formatMonthLabel(key: string): string {
  return new Intl.DateTimeFormat(getIntlLocale(), { month: "short", year: "numeric" }).format(
    new Date(`${key}T00:00:00`)
  );
}

export function toChartPoints(cashFlow: CashFlowResponse | undefined): ChartPoint[] {
  return (
    cashFlow?.points.map((point) => ({
      key: monthKey(point.year, point.month),
      income: Number(point.income),
      expense: Number(point.expense),
      net: Number(point.net),
    })) ?? []
  );
}

/** Same landmark idea as the Net Worth and category-spending charts: year
 * ticks only when the series spans more than one calendar year. */
export function computeYearTicks(keys: string[]): string[] {
  if (keys.length < 2) return [];
  const startYear = Number(keys[0].slice(0, 4));
  const endYear = Number(keys[keys.length - 1].slice(0, 4));
  if (startYear === endYear) return [];
  const ticks: string[] = [];
  for (let year = startYear + 1; year <= endYear; year++) {
    const jan = `${year}-01-01`;
    if (keys.includes(jan)) ticks.push(jan);
  }
  return ticks;
}

/** The hover card, shared by both charts: whichever one is hovered, the
 * month reads the same way and shows the same three figures. Neither chart
 * draws a Y axis (the page's own convention, see NetWorthChart), so this is
 * where the actual amounts are read off. */
export function CashFlowTooltip({
  active,
  payload,
  incomeLabel,
  expenseLabel,
  netLabel,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  incomeLabel: string;
  expenseLabel: string;
  netLabel: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm shadow-md">
      <p className="text-text-muted">{formatMonthLabel(point.key)}</p>
      <p className="text-success">
        {incomeLabel}: {formatCurrency(point.income)}
      </p>
      <p className="text-danger">
        {expenseLabel}: {formatCurrency(point.expense)}
      </p>
      <p className="font-medium text-text-primary">
        {netLabel}: {formatSignedCurrency(point.net)}
      </p>
    </div>
  );
}
