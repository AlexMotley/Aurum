import type { TransactionSort } from "@/api/transactions";

/** One day's worth of transactions, for the Transactions page's per-day
 * cards. */
export interface DayGroup<T> {
  /** The shared yyyy-mm-dd date, which the card puts in its heading. */
  date: string;
  items: T[];
}

/** Splits an already-ordered list into consecutive per-day groups.
 *
 * Grouping happens inside one page of results, after the API has sorted and
 * paginated them — so pagination is untouched, and a day split across a
 * page boundary simply appears at the end of one page and the start of the
 * next, exactly where its transactions are.
 *
 * Days come out in the order their first transaction appears, rather than
 * chronologically, so the page's own sort stays in charge — under a date
 * sort the two are the same thing. Item order within a group is never
 * touched.
 *
 * A non-date sort scatters each day's transactions, which is why the page
 * only groups when shouldGroupByDay says so; this function still handles a
 * repeated day correctly if it is ever called on one. */
export function groupByDay<T extends { date: string }>(items: T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.date === item.date) {
      last.items.push(item);
    } else {
      groups.push({ date: item.date, items: [item] });
    }
  }
  return groups;
}

/** Whether a set of groups reaches across more than one calendar year, and
 * so needs the year spelled out in each heading. "9 Dec" alone is ambiguous
 * in an all-time search; inside a single month it is just noise. */
export function spansMultipleYears(groups: Array<{ date: string }>): boolean {
  if (groups.length < 2) return false;
  const years = new Set(groups.map((group) => group.date.slice(0, 4)));
  return years.size > 1;
}

/** Whether the per-day cards make sense for the sort in force.
 *
 * Only a date sort keeps a day's transactions together. Measured on a real
 * page of 20 rows: by date it comes out as 4 cards, by amount as 16 — a day
 * per row or two, which is card chrome rather than a list. Re-merging those
 * scattered rows into one card per day is not an option either, because it
 * would quietly re-order the page by date while the user has asked for
 * amounts. So an amount sort keeps the single flat list it always had. */
export function shouldGroupByDay(sort: TransactionSort): boolean {
  return sort === "date_desc" || sort === "date_asc";
}
