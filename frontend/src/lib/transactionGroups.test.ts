import { describe, expect, it } from "vitest";
import { groupByDay, shouldGroupByDay, spansMultipleYears } from "@/lib/transactionGroups";

function txn(id: number, date: string) {
  return { id, date };
}

describe("groupByDay", () => {
  it("puts each day's transactions in their own group", () => {
    const groups = groupByDay([
      txn(1, "2026-12-09"),
      txn(2, "2026-12-09"),
      txn(3, "2026-12-07"),
    ]);
    expect(groups.map((group) => group.date)).toEqual(["2026-12-09", "2026-12-07"]);
    expect(groups[0].items.map((item) => item.id)).toEqual([1, 2]);
    expect(groups[1].items.map((item) => item.id)).toEqual([3]);
  });

  it("keeps every transaction exactly once", () => {
    // The groups replace the flat list on screen, so losing or duplicating
    // a row here would silently contradict the page's total count.
    const items = [txn(1, "2026-12-09"), txn(2, "2026-12-07"), txn(3, "2026-12-07"), txn(4, "2026-12-01")];
    const flattened = groupByDay(items).flatMap((group) => group.items);
    expect(flattened).toEqual(items);
  });

  it("never reorders anything", () => {
    // The API has already sorted and paginated; this only inserts
    // boundaries.
    const items = [txn(1, "2026-12-01"), txn(2, "2026-12-09"), txn(3, "2026-12-05")];
    expect(groupByDay(items).map((group) => group.date)).toEqual(["2026-12-01", "2026-12-09", "2026-12-05"]);
  });

  it("opens a second group for a day that comes back later", () => {
    // Not reached in the UI, which only groups under a date sort (see
    // shouldGroupByDay) — but re-merging would mean re-sorting the page by
    // date behind the user's back, so the boundary stays where it falls.
    const groups = groupByDay([txn(1, "2026-12-09"), txn(2, "2026-12-07"), txn(3, "2026-12-09")]);
    expect(groups.map((group) => group.date)).toEqual(["2026-12-09", "2026-12-07", "2026-12-09"]);
    expect(groups.map((group) => group.items.length)).toEqual([1, 1, 1]);
  });

  it("handles a single transaction and an empty page", () => {
    expect(groupByDay([txn(1, "2026-12-09")])).toEqual([{ date: "2026-12-09", items: [txn(1, "2026-12-09")] }]);
    expect(groupByDay([])).toEqual([]);
  });
});

describe("spansMultipleYears", () => {
  it("says no inside one year", () => {
    expect(spansMultipleYears([{ date: "2026-01-01" }, { date: "2026-12-31" }])).toBe(false);
  });

  it("says yes across a new year, where a bare day and month is ambiguous", () => {
    expect(spansMultipleYears([{ date: "2026-12-31" }, { date: "2025-12-31" }])).toBe(true);
  });

  it("says no for one group or none", () => {
    expect(spansMultipleYears([{ date: "2026-12-09" }])).toBe(false);
    expect(spansMultipleYears([])).toBe(false);
  });
});

describe("shouldGroupByDay", () => {
  it("groups under either date sort", () => {
    expect(shouldGroupByDay("date_desc")).toBe(true);
    expect(shouldGroupByDay("date_asc")).toBe(true);
  });

  it("keeps the flat list under an amount sort", () => {
    // 20 rows sorted by amount spread across 16 days on real data — a card
    // each would be chrome, not a list.
    expect(shouldGroupByDay("amount_desc")).toBe(false);
    expect(shouldGroupByDay("amount_asc")).toBe(false);
  });
});
